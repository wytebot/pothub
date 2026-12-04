// The analyze → prepare repair workflow behind deployment log analysis. Every step is written to a terminal-style log.
import { askAgent, askOverFiles, TooLarge, type Block } from './agent';
import { getTree, readFile, readBlobText, commitFiles, github, type FileChange, type TreeItem } from './github';
import { importsOf, unresolvedImports, IGNORED, CONFIG_FILES } from './imports';
import { applyBlocks, checkChange, miniDiff, parseAffected, affectedFromSection, parseBlocks, parseFiles, stripAffected, type Affected } from './patch';
import { FIX_LIMITS, autoCommitVerdict, commitMessage, errorLocations, excerpt, isHeavyPath, locationsFor, packContext, packageJsonIssues, parseVerdict, priorChangesText, section, suppressionsAdded, type ContextEntry } from './fixKit';
import { resolvePaths } from './buildLog';
import { auditSource } from '../codelab/audit';
import { mapLimit } from '../agent/chunking';
import type { RunLog } from '../agent/log';

export interface Failure {
  kind: 'vercel' | 'github';
  title: string;            // e.g. "Vercel build ba24050"
  repo: string;             // owner/name
  branch: string;
  error: string;            // the error text shown on the card
  log: string;              // the tail of the build log
  named: string[];          // files the error names
}
export interface Analysis { text: string; note: string; affected: Affected[]; files: Record<string, string>; tree: TreeItem[]; chunked: boolean }
export interface Prepared {
  changes: FileChange[]; before: Record<string, string | null>; summary: string[]; failed: string[]; diffs: Record<string, string[]>;
  warnings: string[];                                  // things to read after the commit (for example a lock file that was not updated)
  review: { ran: boolean; ok: boolean; notes: string[] };   // the second agent's check of the finished change
  auto: { ok: boolean; reasons: string[] };            // whether the change may be committed without a person reading it first
}
export interface Committed { sha: string; url: string; files: number }

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export const ANALYZE_SYSTEM = `You are a senior build and release engineer. A build failed and you must explain it thoroughly to the person who owns the repository.
Work only from evidence: the error, the build log and the repository files you are given. Never invent files, functions, line numbers or package versions; if something cannot be known from the material, say what is missing.
Write a complete, readable explanation, not a summary. Use these Markdown sections, in this order, each with a ## heading:
## What happened
A plain-language account of the failed build: which step failed, what the tool was doing and what it reported.
## Root cause
Exactly why it failed: the file(s), line(s), names and the mistaken assumption. Quote the key log line(s) in a code block.
## Evidence
The chain of proof from the log to the files: what each relevant log line means and which file it points to.
## Affected files
One short subsection per file that must change (path in code font): what is wrong in it now and what it must contain instead. Then one line naming related files that need no change.
## Why this breaks the build
How the problem spreads (imports, types, configuration, ordering) and why the build tool stops.
## How to fix it
Numbered steps, in order, specific enough to carry out.
## How to confirm
Which build step should pass afterwards and what the log will show.
## How to prevent it
Two or three concrete habits or checks.
If the cause is not in the code (an environment variable, a project setting, a file in the wrong folder), say so plainly under Root cause and explain what to change outside the repository.
Finish with ONE fenced json block and nothing after it, listing only the files that must change, with paths exactly as they appear in the repository tree:
\`\`\`json
{"files":[{"path":"src/example.ts","action":"edit","reason":"why"}]}
\`\`\`
action is "edit", "create" or "delete". Use {"files":[]} when no repository file needs to change.`;

const FIX_SYSTEM = `You are a careful senior engineer who writes the code changes that repair a failed build. The changes are committed to the repository, so they must be correct.
Rules:
- Cure the root cause the analysis names. Never hide the error: no @ts-ignore, @ts-nocheck, eslint-disable, new "any" types, loosened compiler options, deleted tests or skipped checks.
- Make the smallest change that fixes the problem. Keep the file's style, imports, exports and every signature other files rely on. Never change unrelated code.
- Match names exactly as they exist elsewhere in the repository (an import must name something that is really exported there). Never import a file that does not exist unless this fix creates it.
- Add a dependency to package.json only when the log shows it missing; never use "latest", "*" or a URL, and keep versions in the style the file already uses.
- Never leave placeholders such as "rest of file" or "...". Never add secrets, keys or tokens.`;

const cleanTree = (tree: TreeItem[]) => tree.filter((t) => !IGNORED.test(t.path) && !isHeavyPath(t.path));

/** Reads the repository around a failure and explains it. Nothing is changed. */
export async function analyze(token: string, f: Failure, o: { signal: AbortSignal; log: RunLog; onText: (t: string) => void; history?: { role: 'user' | 'assistant'; text: string }[] }): Promise<Analysis> {
  const { log, signal } = o;
  log.say('info', 'Phase 1 · Reading the repository and the failed build');
  const s1 = log.start('cmd', `git ls-tree -r ${f.repo}@${f.branch}`);
  const { tree: full, truncated } = await getTree(token, f.repo, f.branch);
  const tree = cleanTree(full); const paths = new Set(tree.map((t) => t.path));
  log.done(s1, `${tree.length} files${truncated ? ' (GitHub listed part of a large repository)' : ''}`);

  // Files the error names, the config files, and what the named files import (one level).
  const named = resolvePaths(f.named, [...paths]);
  const config = CONFIG_FILES.filter((c) => paths.has(c));
  // A failing test file comes with the source file it tests, and the other way round.
  const pairs = new Set<string>();
  for (const p of named) {
    const src = p.replace(/\.(?:test|spec)(\.[cm]?[jt]sx?)$/, '$1');
    if (src !== p) { if (paths.has(src)) pairs.add(src); continue; }
    const m = p.match(/^(.*)(\.[cm]?[jt]sx?)$/); if (!m) continue;
    for (const k of ['test', 'spec']) { const t = `${m[1]}.${k}${m[2]}`; if (paths.has(t)) pairs.add(t); }
  }
  const want = new Set<string>([...named, ...config, ...pairs]);
  const s2 = log.start('cmd', `git show ${named.length ? named.join(' ') : 'config files'}`);
  const files: Record<string, string> = {};
  const heavy: string[] = [];
  const nameSet = new Set(named);
  const load = async (list: string[]) => {
    const bySha = new Map(tree.map((t) => [t.path, t]));
    await mapLimit(list.filter((p) => !(p in files)), 12, async (p) => {
      const item = bySha.get(p); const size = item?.size ?? 0;
      // Heavy files (generated, data, very large) are never sent to an agent; a named file may be larger because it is shown as excerpts.
      if (isHeavyPath(p, size, nameSet.has(p))) { heavy.push(p); return; }
      const t = item?.sha ? await readBlobText(token, f.repo, item.sha) : await readFile(token, f.repo, p, f.branch); if (t !== null) files[p] = t;
    });
  };
  await load([...want]);
  const imports = new Set<string>();
  for (const p of named) if (files[p]) for (const i of importsOf(p, files[p], paths)) if (!want.has(i)) imports.add(i);
  await load([...imports].slice(0, 8));
  log.done(s2, `${Object.keys(files).length} files read${heavy.length ? ` · ${heavy.length} heavy file${heavy.length === 1 ? '' : 's'} not sent` : ''}`);
  if (signal.aborted) throw new Error('Cancelled.');

  // What the agents see: the failing files around the failing lines, the config files, then imports, all inside one small budget.
  const locs = errorLocations(`${f.error}\n${f.log}`);
  const order = [...named, ...pairs, ...config, ...imports];
  const entries: ContextEntry[] = order.filter((p) => files[p] !== undefined).map((p) => ({ path: p, text: files[p], lines: locationsFor(p, locs), cap: nameSet.has(p) ? 12_000 : config.includes(p) ? 4_000 : 6_000 }));
  const ctx = packContext(entries);
  if (ctx.partial.length || ctx.skipped.length) log.say('info', 'trimmed what is sent to the agents', `${ctx.partial.length ? `excerpts of ${ctx.partial.join(', ')}` : ''}${ctx.partial.length && ctx.skipped.length ? ' · ' : ''}${ctx.skipped.length ? `left out ${ctx.skipped.join(', ')}` : ''}`);

  const listing = tree.slice(0, 800).map((t) => t.path).join('\n') + (tree.length > 800 ? `\n… ${tree.length - 800} more files` : '');
  const blocks: Block[] = [{ path: 'REPOSITORY FILE LIST', text: listing }, ...ctx.blocks];
  const header = `Repository: ${f.repo} (account ${f.repo.split('/')[0]}), branch ${f.branch}\nFailure: ${f.title}\n\nError shown to the person:\n${f.error.slice(0, FIX_LIMITS.errorChars)}\n\nEnd of the build log:\n${f.log.slice(-FIX_LIMITS.logChars)}\n\nLong files are shown as excerpts around the failing lines; ⋯ lines omitted ⋯ marks what was left out.`;

  const r = await askOverFiles({
    signal, log, onText: o.onText, system: ANALYZE_SYSTEM, long: true, blocks, header,
    mapTask: 'List which of these files (and which lines) relate to the error, what they import or export that matters, and anything in them that could cause it. Keep exact names and paths.',
    final: 'Now write the analysis in the required structure, ending with the json block.',
  });
  return { text: r.text, note: stripAffected(r.text), affected: (() => { const j = parseAffected(r.text); return j.length ? j : affectedFromSection(r.text, paths); })(), files, tree, chunked: r.chunked };
}

/** A question about the same failure, answered from the analysis (no files are re-sent). */
export async function followUp(f: Failure, a: Analysis, history: { role: 'user' | 'assistant'; text: string }[], question: string, o: { signal: AbortSignal; log: RunLog; onText: (t: string) => void }): Promise<string> {
  const ctx = `Repository ${f.repo}@${f.branch}. Failure: ${f.title}\nError:\n${f.error}\n\nYour earlier analysis:\n${a.note.slice(0, 6000)}`;
  const r = await askAgent({ ...o, system: `${ANALYZE_SYSTEM.split('Structure the answer')[0]}Answer the person's follow-up question directly and briefly. Do not repeat the whole analysis.`, history: [{ role: 'user', text: ctx }, { role: 'assistant', text: 'Understood.' }, ...history], prompt: question });
  return r.text;
}

const related = (a: Analysis, skip: string): string => {
  const names = Object.keys(a.files).filter((p) => p !== skip && a.files[p].length <= 6000).slice(0, 4);
  return names.length ? `\n\nOther files for reference (do not rewrite them):\n${names.map((p) => `=== ${p} ===\n${a.files[p]}`).join('\n\n')}` : '';
};

/** Refresh the branch/tree and current contents before preparing a manual repair bundle. */
export async function refreshRepairContext(token: string, f: Failure, a: Analysis, o: { signal: AbortSignal; log: RunLog }): Promise<Analysis> {
  const { signal, log } = o;
  if (signal.aborted) throw new Error('Cancelled.');
  log.say('info', 'Refreshing repository context before preparing changes');
  const { tree, truncated } = await getTree(token, f.repo, f.branch);
  const paths = new Set(tree.map(item => item.path));
  const refreshed: Affected[] = [];
  const seen = new Set<string>();
  const files = { ...a.files };
  for (const item of a.affected) {
    if (signal.aborted) throw new Error('Cancelled.');
    let path = item.path;
    if (item.action !== 'create' && !paths.has(path)) path = resolvePaths([path], [...paths])[0] ?? path;
    const exists = paths.has(path);
    if (item.action === 'create' && exists) {
      log.say('warn', `create target now exists · ${path}`, 'switching to edit after refresh');
      const content = await readFile(token, f.repo, path, f.branch);
      if (content === null) throw new Error(`The file ${path} now exists but could not be read. Repair preparation stopped.`);
      files[path] = content; refreshed.push({ ...item, path, action: 'edit' }); continue;
    }
    if (item.action !== 'create' && !exists) throw new Error(`Affected file ${path} is missing from the refreshed branch. Refresh the analysis before repairing.`);
    if (exists && (item.action === 'edit' || item.action === 'delete')) {
      const content = await readFile(token, f.repo, path, f.branch);
      if (content === null) throw new Error(`Could not refresh ${path} (binary or too large). Repair preparation stopped.`);
      files[path] = content;
    }
    if (!seen.has(path)) { seen.add(path); refreshed.push({ ...item, path }); }
  }
  log.say('ok', `repository refreshed · ${tree.length} files${truncated ? ' · tree listing truncated' : ''}`);
  return { ...a, tree, affected: refreshed, files };
}

const emptyPrepared = (): Prepared => ({ changes: [], before: {}, summary: [], failed: [], diffs: {}, warnings: [], review: { ran: false, ok: true, notes: [] }, auto: { ok: true, reasons: [] } });

/** One pass over the affected files: writes each corrected file, checking it before it is accepted. `concerns` are a reviewer's objections to an earlier pass. */
async function writeFiles(token: string, f: Failure, a: Analysis, o: { signal: AbortSignal; log: RunLog; plan: string; locs: Record<string, number[]>; concerns: string[] }): Promise<Prepared> {
  const { log, signal } = o;
  const out = emptyPrepared();
  const paths = new Set(a.tree.map((t) => t.path));
  // Files this fix creates or deletes count when an import is checked, so two files that belong together do not reject each other.
  const known = new Set(paths);
  for (const it of a.affected) { if (it.action === 'create') known.add(it.path); if (it.action === 'delete') known.delete(it.path); }
  const hasLock = [...paths].some((p) => /(?:^|\/)(?:package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/.test(p));
  const analysisText = a.note.slice(0, 4000);
  for (const item of a.affected) {
    if (signal.aborted) throw new Error('Cancelled.');
    let path = item.path;
    if (item.action !== 'create' && !paths.has(path)) { const hit = resolvePaths([path], [...paths])[0]; if (hit) path = hit; }
    if (item.action === 'edit' && !paths.has(path)) { out.failed.push(`${item.path}: not in the repository`); log.say('err', `edit ${item.path}`, 'that file is not in the repository'); continue; }
    if (item.action === 'delete') {
      if (!paths.has(path)) { out.failed.push(`${path}: not in the repository`); continue; }
      out.changes.push({ path, content: null }); out.before[path] = a.files[path] ?? null; out.diffs[path] = ['(file deleted)']; out.summary.push(`delete ${path}`); log.say('ok', `rm ${path}`, item.reason); continue;
    }
    const exists = paths.has(path);
    if (exists && a.files[path] === undefined) {
      const size = a.tree.find((t) => t.path === path)?.size ?? 0;
      if (isHeavyPath(path, size, true)) { out.failed.push(`${path}: too large or generated to send to an agent`); log.say('err', `read ${path}`, 'too large or generated to send to an agent'); continue; }
      const t = await readFile(token, f.repo, path, f.branch); if (t !== null) a.files[path] = t;
    }
    const before = exists ? (a.files[path] ?? null) : null;
    if (exists && before === null) { out.failed.push(`${path}: could not be read (binary or too large)`); log.say('err', `read ${path}`, 'could not be read'); continue; }
    const s = log.start('cmd', `${exists ? 'edit' : 'create'} ${path}`);
    // Small files are rewritten whole. A larger file is never sent whole: the agent sees excerpts around the failing lines and answers with search/replace blocks.
    let whole = !exists || before!.length <= FIX_LIMITS.wholeMax;
    let radius = 40; let excerptMax: number = FIX_LIMITS.excerptMax;
    const lines = locationsFor(path, o.locs);
    let feedback = ''; let done = false;
    for (let attempt = 0; attempt < 3 && !done; attempt++) {
      let shown = '';
      if (!exists) shown = `Create the new file ${path}.`;
      else if (whole) shown = `Current content of ${path}:\n=== ${path} ===\n${before}`;
      else { const x = excerpt(before!, lines, { max: excerptMax, radius }); shown = `${path} is a large file (${before!.length.toLocaleString()} characters), so only excerpts are shown. Lines marked "⋯ lines a–b omitted ⋯" are not part of the file; never put them in a SEARCH block.\n=== ${path} (excerpts) ===\n${x.text}`; }
      const how = whole
        ? `Return the COMPLETE new content of the file in this exact format and nothing else:\n=== FILE: ${path} ===\n<entire file>\n=== END FILE ===`
        : `Return ONLY the edits, each in this exact format (SEARCH must be copied exactly from the excerpts above and appear once in the file; include enough neighbouring lines to make it unique):\n<<<<<<< SEARCH\n<exact existing lines>\n=======\n<replacement lines>\n>>>>>>> REPLACE`;
      const concerns = o.concerns.length ? `\n\nA reviewer rejected an earlier attempt at this fix for these reasons. Address every one:\n${o.concerns.map((c) => `- ${c}`).join('\n')}` : '';
      const prompt = `Repository ${f.repo}@${f.branch}\nFailure: ${f.title}\nError:\n${f.error.slice(0, 2500)}\n\nAnalysis:\n${analysisText}\n\nWhy this file: ${item.reason || 'it is part of the failure'}${o.plan ? `\n\nHow to fix it:\n${o.plan.slice(0, 2500)}` : ''}${priorChangesText(out.changes, out.diffs)}\n\n${shown}${related(a, path)}${concerns}\n\n${how}${feedback}`;
      let text: string;
      try { text = (await askAgent({ signal, log, system: FIX_SYSTEM, prompt, code: true, role: `writing ${path}` })).text; }
      catch (e) {
        if (e instanceof TooLarge && !whole) { radius = Math.max(8, Math.floor(radius / 2)); excerptMax = Math.max(3_000, Math.floor(excerptMax / 2)); feedback = ''; continue; }
        log.fail(s, msg(e)); out.failed.push(`${path}: ${msg(e)}`); done = true; break;
      }
      let after: string | null = null; let problem = '';
      if (whole) { const got = parseFiles(text).find((x) => x.path === path) ?? (parseFiles(text).length === 1 ? parseFiles(text)[0] : undefined); if (got) after = got.content; else problem = 'the answer did not contain the file in the required format'; }
      else { const res = applyBlocks(before!, parseBlocks(text)); if (res.ok) after = res.text; else problem = res.error; }
      if (after !== null) {
        const v = checkChange(path, before, after, { whole });
        // A fix must not introduce a secret, a private key or dynamic code execution that the file did not already have.
        const had = new Set(before === null ? [] : auditSource(path, before).filter((x) => x.severity === 'high').map((x) => x.rule));
        for (const x of auditSource(path, after)) if (x.severity === 'high' && !had.has(x.rule)) v.problems.push(`it adds a ${x.rule.replace('-', ' ')} (line ${x.line})`);
        if (before !== null && before === after) v.problems.push('the file came back unchanged, so it does not contain a fix');
        // A fix cures the error; it does not hide it, point at files that do not exist, or damage package.json.
        const hidden = suppressionsAdded(path, before, after); if (hidden.length) v.problems.push(`it adds ${hidden.join(' and ')}; fix the cause instead`);
        if (/\.[cm]?[jt]sx?$/i.test(path)) {
          const was = new Set(before === null ? [] : unresolvedImports(path, before, known));
          const bad = unresolvedImports(path, after, known).filter((x) => !was.has(x)); if (bad.length) v.problems.push(`it imports ${bad.slice(0, 3).join(', ')}, which does not exist in the repository`);
        }
        if (/(?:^|\/)package\.json$/.test(path)) { const pj = packageJsonIssues(before, after, hasLock); v.problems.push(...pj.problems); for (const w of pj.warnings) if (!out.warnings.includes(w)) out.warnings.push(w); }
        v.ok = v.problems.length === 0;
        if (v.ok) { out.changes.push({ path, content: after }); out.before[path] = before; out.diffs[path] = before === null ? after.split('\n').slice(0, 40).map((l) => `+ ${l}`) : miniDiff(before, after); out.summary.push(`${exists ? 'edit' : 'create'} ${path}`); log.done(s, `${before === null ? after.split('\n').length : out.diffs[path].filter((l) => /^[+-] /.test(l)).length} lines changed · checks passed`); done = true; break; }
        problem = v.problems.join('; ');
      }
      log.say('warn', `${path}: change rejected`, problem);
      feedback = `\n\nYour previous answer was rejected because ${problem}. Try again and follow the format exactly.`;
      if (!whole && /could not be found|matches/.test(problem)) {
        // The block did not match: show more of the file. A mid-sized file may be shown whole; a heavy one never is.
        radius *= 2; excerptMax = Math.min(36_000, excerptMax * 2);
        if (before!.length <= 36_000) { whole = true; feedback += ' This time return the complete file.'; }
      }
    }
    if (!done) { log.fail(s, 'could not produce a safe change'); out.failed.push(`${path}: no safe change could be produced`); }
  }
  return out;
}

const REVIEW_SYSTEM = `You are a strict reviewer of an automatic build fix that will be committed to a repository without a person reading it first.
Judge only from the error, the root cause and the diffs you are given. Answer "revise" when the change: does not address the reported error; fixes a different problem; imports or uses a name that is not shown to exist; removes working behaviour; hides the error (suppression comments, "any", loosened compiler options, skipped or deleted tests); or is much larger than the problem needs. Otherwise answer "ok".
Reply with ONE json object and nothing else: {"verdict":"ok"|"revise","problems":["short, specific reasons"]}`;

/** A second agent reads the finished change (diffs only, never whole files) and says whether it fixes the error. */
async function reviewFix(f: Failure, a: Analysis, p: Prepared, o: { signal: AbortSignal; log: RunLog }): Promise<{ ok: boolean; problems: string[]; ran: boolean }> {
  const diffs = p.changes.map((c) => `--- ${c.path}\n${(p.diffs[c.path] ?? []).join('\n')}`).join('\n\n').slice(0, 12_000);
  const prompt = `Error:\n${f.error.slice(0, 2_500)}\n\nRoot cause (from the analysis):\n${section(a.note, 'Root cause', 1_500) || a.note.slice(0, 1_500)}\n\nChanges ("+" added, "-" removed):\n${diffs}`;
  try {
    const r = await askAgent({ signal: o.signal, log: o.log, system: REVIEW_SYSTEM, prompt, role: 'reviewing the fix' });
    const v = parseVerdict(r.text);
    if (v.inconclusive) { o.log.say('warn', 'the review answer could not be read', 'continuing on the automatic checks'); return { ok: true, problems: [], ran: false }; }
    return { ok: v.ok, problems: v.problems, ran: true };
  } catch (e) {
    if (msg(e) === 'Cancelled.' || o.signal.aborted) throw e;
    o.log.say('warn', 'the review step did not run', msg(e).slice(0, 120));
    return { ok: true, problems: [], ran: false };
  }
}

/**
 * Writes the corrected code for every affected file, checks it, has a second agent review it and, when the review objects, tries once more with those objections.
 * Nothing is committed here. `auto` says whether the result may be committed without a person reading it.
 */
export async function prepareFix(token: string, f: Failure, a: Analysis, o: { signal: AbortSignal; log: RunLog; plan?: string }): Promise<Prepared> {
  const { log, signal } = o;
  const plan = o.plan ?? section(a.note, 'How to fix it');
  const locs = errorLocations(`${f.error}\n${f.log}`);
  let out = await writeFiles(token, f, a, { signal, log, plan, locs, concerns: [] });
  if (!out.changes.length || out.failed.length) return out;   // nothing to review: the person is told what could not be written
  const s = log.start('cmd', 'review the fix against the error');
  let review = await reviewFix(f, a, out, { signal, log });
  if (!review.ok) {
    log.fail(s, `the reviewer objected · ${review.problems.length} concern${review.problems.length === 1 ? '' : 's'}`);
    for (const p of review.problems) log.say('warn', 'review', p);
    log.say('info', 'Writing the fix again with the reviewer’s concerns');
    const second = await writeFiles(token, f, a, { signal, log, plan, locs, concerns: review.problems });
    if (second.changes.length && !second.failed.length) {
      const s2 = log.start('cmd', 'review the second attempt');
      const again = await reviewFix(f, a, second, { signal, log });
      if (again.ok) log.done(s2, 'accepted'); else log.fail(s2, 'the reviewer still objects');
      out = second; review = again;
    }
  } else log.done(s, review.ran ? 'the reviewer accepts the change' : 'continuing on the automatic checks');
  out.review = { ran: review.ran, ok: review.ok, notes: review.problems };
  const verdict = autoCommitVerdict(out.changes, out.before);
  out.auto = verdict;
  if (!verdict.ok) log.say('warn', 'a person should read this change before it is committed', verdict.reasons.join('; '));
  return out;
}

const branchRef = (f: Failure) => `/repos/${f.repo}/git/ref/heads/${f.branch.split('/').map(encodeURIComponent).join('/')}`;

/** Throws when a file the fix replaces has changed on the branch since it was read, so a newer commit is never overwritten. */
export async function ensureBranchUnchanged(token: string, f: Failure, p: Prepared, o: { signal: AbortSignal; log: RunLog }): Promise<void> {
  const s = o.log.start('cmd', `git fetch ${f.repo} ${f.branch} · check ${p.changes.length} file${p.changes.length === 1 ? '' : 's'} are unchanged`);
  for (const c of p.changes) {
    if (o.signal.aborted) throw new Error('Cancelled.');
    const was = p.before[c.path] ?? null; const now = await readFile(token, f.repo, c.path, f.branch);
    if (was !== null && now !== was) { o.log.fail(s, `${c.path} changed`); throw new Error(`${c.path} changed on ${f.branch} while the fix was being prepared. Nothing was committed. Analyze again to fix the newest version.`); }
    if (was === null && now !== null) { o.log.fail(s, `${c.path} appeared`); throw new Error(`${c.path} now exists on ${f.branch}. Nothing was committed. Analyze again.`); }
  }
  o.log.done(s, 'branch unchanged');
}

/** Commits the whole fix as one commit on the failing branch. */
export async function commitFix(token: string, f: Failure, p: Prepared, o: { log: RunLog }): Promise<Committed> {
  const s = o.log.start('cmd', `git commit && git push origin ${f.branch}`);
  try {
    const r = await commitFiles(token, f.repo, f.branch, p.changes, commitMessage(f, p.changes.map((c) => c.path)));
    o.log.done(s, `${r.sha.slice(0, 7)} · ${p.changes.length} file${p.changes.length === 1 ? '' : 's'}`);
    return { ...r, files: p.changes.length };
  } catch (e) { o.log.fail(s, msg(e).slice(0, 140)); throw e; }
}

/** Puts the files back as they were before the fix, as a new commit, unless the branch has moved on since. */
export async function undoFix(token: string, f: Failure, p: Prepared, done: Committed, o: { log: RunLog }): Promise<Committed> {
  const head = await github<{ object: { sha: string } }>(token, branchRef(f));
  if (head.object.sha !== done.sha) throw new Error(`${f.branch} has newer commits than the fix, so it cannot be undone automatically. Revert ${done.sha.slice(0, 7)} on GitHub instead.`);
  const back: FileChange[] = p.changes.map((c) => ({ path: c.path, content: p.before[c.path] ?? null }));
  const s = o.log.start('cmd', `git revert ${done.sha.slice(0, 7)}`);
  try {
    const r = await commitFiles(token, f.repo, f.branch, back, `Revert "${commitMessage(f, []).split('\n')[0]}"\n\nUndo of the automatic fix ${done.sha.slice(0, 7)}.\n`);
    o.log.done(s, r.sha.slice(0, 7)); return { ...r, files: back.length };
  } catch (e) { o.log.fail(s, msg(e).slice(0, 140)); throw e; }
}
