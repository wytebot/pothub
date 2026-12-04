// Pure helpers behind "Fix & commit": what is too heavy to send to an agent, how a large file is shown as excerpts around the failing lines,
// which log lines point at which file lines, and what must never be committed without a person looking first.
// Free of imports so it is cheap to test.

export const FIX_LIMITS = {
  namedMax: 150_000,     // a file the error names is fetched up to this size (it is shown to agents as excerpts when large)
  contextMax: 60_000,    // any other file is fetched only up to this size
  wholeMax: 16_000,      // up to this size an agent may rewrite the whole file; larger files are edited with search/replace blocks
  excerptMax: 12_000,    // a larger file is shown to an agent as excerpts of at most this many characters
  contextBudget: 24_000, // all repository files sent for the analysis together (keeps the analysis to one request)
  logChars: 8_000,       // the end of the build log sent to an agent
  errorChars: 3_000,
  autoFiles: 8,          // more files than this are never committed automatically
  autoLines: 600,        // more changed lines than this are never committed automatically
  autoDeletes: 2,
};

/** Files an agent can never use well: minified or generated code, data, archives, binaries, vendored and cached folders. */
const HEAVY = /\.(?:min\.(?:js|css|mjs)|map|snap|log|sqlite3?|db|wasm|tgz|gz|bz2|xz|7z|rar|bin|dat|csv|tsv|ndjson|jsonl|parquet|psd|mov|avi|mkv|docx?|xlsx?|pptx?|ipynb|apk|aab|so|dylib|dll|exe|class|pyc)$|(?:^|\/)(?:vendor|third[_-]party|\.yarn|\.pnpm-store|__snapshots__|fixtures?|out|\.turbo|\.cache|\.gradle|Pods|\.dart_tool|\.idea)\/|(?:^|\/)[^/]*(?:bundle|chunk|vendor)[^/]*\.[cm]?js$/i;
const DATA = /\.(?:json|ya?ml|xml|txt|md)$/i;
const CONFIG_BASE = /^(?:package|tsconfig[\w.-]*|vercel|capacitor\.config|\.eslintrc|jsconfig)\.?/i;

/** True when a file should not be sent to an agent. `size` is in characters (or bytes); 0 means unknown. */
export function isHeavyPath(path: string, size = 0, named = false): boolean {
  if (HEAVY.test(path)) return true;
  if (size > (named ? FIX_LIMITS.namedMax : FIX_LIMITS.contextMax)) return true;
  const base = path.split('/').pop() ?? path;
  return size > 40_000 && DATA.test(path) && !CONFIG_BASE.test(base);
}

const norm = (p: string) => p.replace(/^\/vercel\/path\d+\//, '').replace(/^\/home\/runner\/work\/[^/]+\/[^/]+\//, '').replace(/^\.\//, '');
const LOC = /([\w@.\-/]+\.(?:tsx?|jsx?|mjs|cjs|mts|cts|vue|svelte|css|scss|json|py|go|rs))(?:\((\d+)(?:,\d+)?\)|:(\d+)(?::\d+)?)/g;

/** Line numbers the log names, by file: `src/a.ts(12,5)` and `src/a.ts:12:5` both give `{ 'src/a.ts': [12] }`. */
export function errorLocations(text: string): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const m of text.matchAll(LOC)) {
    const line = Number(m[2] ?? m[3]); if (!Number.isFinite(line) || line < 1 || line > 1_000_000) continue;
    const p = norm(m[1]); if (/^(?:node_modules|\.\.)\//.test(p)) continue;
    const list = (out[p] ??= []); if (!list.includes(line)) list.push(line);
  }
  return out;
}

/** The line numbers that belong to a repository path (a log may name only a sub-folder path or a bare file name). */
export function locationsFor(path: string, locs: Record<string, number[]>): number[] {
  const hit = new Set<number>();
  for (const [k, lines] of Object.entries(locs)) if (k === path || path.endsWith(`/${k}`) || k.endsWith(`/${path}`)) lines.forEach((n) => hit.add(n));
  return [...hit].sort((a, b) => a - b).slice(0, 12);
}

const GAP = (a: number, b: number) => `⋯ lines ${a}–${b} omitted ⋯`;

/**
 * A large file as excerpts: the first lines (imports and setup) and a window around every line the log names. Short files are returned whole.
 * The omission markers are not part of the file; the text between them is copied exactly, so a search/replace block taken from it still matches.
 */
export function excerpt(text: string, lines: number[], o: { max?: number; radius?: number; head?: number } = {}): { text: string; partial: boolean } {
  const max = o.max ?? FIX_LIMITS.excerptMax;
  if (text.length <= max) return { text, partial: false };
  const all = text.split('\n'); const head = o.head ?? 30;
  let radius = o.radius ?? 40; let out = '';
  for (let pass = 0; pass < 6; pass++) {
    const keep = new Uint8Array(all.length);
    for (let i = 0; i < Math.min(head, all.length); i++) keep[i] = 1;
    // Without a known line the end of the file is shown too, since failures often sit in the last function.
    const marks = lines.length ? lines : [all.length - 10];
    for (const n of marks) for (let i = Math.max(0, n - 1 - radius); i <= Math.min(all.length - 1, n - 1 + radius); i++) keep[i] = 1;
    const parts: string[] = []; let i = 0;
    while (i < all.length) {
      if (keep[i]) { parts.push(all[i]); i++; continue; }
      let j = i; while (j < all.length && !keep[j]) j++;
      parts.push(GAP(i + 1, j)); i = j;
    }
    out = parts.join('\n');
    if (out.length <= max || radius <= 3) break;
    radius = Math.max(3, Math.floor(radius / 2));
  }
  return { text: out.length > max ? `${out.slice(0, max - 9)}\n⋯ cut ⋯` : out, partial: true };
}

export interface ContextEntry { path: string; text: string; lines?: number[]; cap?: number }
/** Fits files into one budget, in the order given: a file over its cap is cut to excerpts and files that no longer fit are left out. */
export function packContext(entries: ContextEntry[], budget = FIX_LIMITS.contextBudget): { blocks: { path: string; text: string }[]; partial: string[]; skipped: string[] } {
  const blocks: { path: string; text: string }[] = []; const partial: string[] = []; const skipped: string[] = []; const seen = new Set<string>();
  let left = budget;
  for (const e of entries) {
    if (seen.has(e.path)) continue; seen.add(e.path);
    const room = Math.min(e.cap ?? 6_000, left);
    if (room < 1_200) { skipped.push(e.path); continue; }
    const x = excerpt(e.text, e.lines ?? [], { max: room });
    blocks.push({ path: e.path, text: x.text }); left -= x.text.length + e.path.length + 12;
    if (x.partial) partial.push(e.path);
  }
  return { blocks, partial, skipped };
}

/** The body of a `## Heading` section of an analysis. */
export function section(text: string, heading: string, max = 3_000): string {
  const esc = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = text.match(new RegExp(`(?:^|\\n)#{2,4}\\s*${esc}\\s*\\n([\\s\\S]*?)(?=\\n#{2,4}\\s|\\n\`\`\`json|$)`, 'i'));
  return (m?.[1] ?? '').trim().slice(0, max);
}

/** How many lines differ between two versions of a file (null is an absent file). */
export function lineDelta(before: string | null, after: string | null): number {
  if (before === after) return 0;
  const a = (before ?? '').split('\n'); const b = (after ?? '').split('\n');
  if (before === null) return b.length; if (after === null) return a.length;
  let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length - 1; let eb = b.length - 1; while (ea >= s && eb >= s && a[ea] === b[eb]) { ea--; eb--; }
  return Math.max(0, ea - s + 1) + Math.max(0, eb - s + 1);
}

// A fix that hides the error instead of curing it is not a fix.
const SUPPRESS: [RegExp, string][] = [
  [/@ts-ignore|@ts-nocheck|@ts-expect-error/g, 'a TypeScript suppression comment'],
  [/eslint-disable/g, 'an eslint-disable comment'],
  [/\bas any\b|:\s*any\b/g, 'a new "any" type'],
];
/** Suppressions a rewritten file has more of than the original (empty when the change adds none). */
export function suppressionsAdded(path: string, before: string | null, after: string): string[] {
  const out: string[] = [];
  if (/\.[cm]?[jt]sx?$/i.test(path)) for (const [re, label] of SUPPRESS) if ((after.match(re)?.length ?? 0) > (before?.match(re)?.length ?? 0)) out.push(label);
  if (/(?:^|\/)tsconfig[\w.-]*\.json$/i.test(path)) {
    const loose = /"(?:strict|noImplicitAny)"\s*:\s*false/g;
    const had = new Set((before?.match(loose) ?? []).map((x) => x.replace(/\s/g, '')));
    for (const x of after.match(loose) ?? []) { const k = x.replace(/\s/g, ''); if (!had.has(k)) out.push(`the loosened compiler option ${k}`); }
  }
  return out;
}

/** Problems and warnings for a changed package.json. Only the parts a build fix must not damage are checked. */
export function packageJsonIssues(before: string | null, after: string, hasLockfile: boolean): { problems: string[]; warnings: string[] } {
  const problems: string[] = []; const warnings: string[] = [];
  let a: Record<string, any>; let b: Record<string, any>;
  try { b = JSON.parse(after); a = before ? JSON.parse(before) : {}; } catch { return { problems, warnings }; }
  if (before && a.scripts?.build && !b.scripts?.build) problems.push('it removes the "build" script');
  if (before && a.name && b.name !== a.name) problems.push('it renames the package');
  let depsChanged = false;
  for (const group of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    const x = (a[group] ?? {}) as Record<string, string>; const y = (b[group] ?? {}) as Record<string, string>;
    for (const [name, range] of Object.entries(y)) {
      if (x[name] === range) continue;
      depsChanged = true;
      if (typeof range !== 'string' || /^(?:\*|latest|next|x)?$/i.test(range.trim())) problems.push(`${name} is set to "${range}"; use a real version range`);
      else if (/^(?:git|github:|https?:|file:|link:|ssh:)/i.test(range.trim())) problems.push(`${name} points at "${range.slice(0, 40)}" instead of a registry version`);
    }
    for (const name of Object.keys(x)) if (!(name in y)) depsChanged = true;
  }
  if (depsChanged && hasLockfile) warnings.push('package.json dependencies changed but the lock file was not updated; run an install and commit the lock file if your build uses "npm ci".');
  return { problems, warnings };
}

const SENSITIVE = /^\.github\/workflows\/|(?:^|\/)\.env(?:\.[^/]+)?$|(?:^|\/)(?:package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$|\.(?:pem|key|p12|pfx|keystore)$|(?:^|\/)(?:id_rsa|id_ed25519)$/i;
const TEST_FILE = /(?:\.(?:test|spec)\.[cm]?[jt]sx?$)|(?:^|\/)__tests__\//i;

/** Whether a prepared fix may be committed without a person reading it first; otherwise it is offered as a repair ZIP. */
export function autoCommitVerdict(changes: { path: string; content: string | null }[], before: Record<string, string | null>): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (changes.length > FIX_LIMITS.autoFiles) reasons.push(`it changes ${changes.length} files (the automatic limit is ${FIX_LIMITS.autoFiles})`);
  const deletes = changes.filter((c) => c.content === null);
  if (deletes.length > FIX_LIMITS.autoDeletes) reasons.push(`it deletes ${deletes.length} files`);
  const tests = deletes.filter((c) => TEST_FILE.test(c.path)); if (tests.length) reasons.push(`it deletes a test file (${tests[0].path}); removing a failing test is not a fix`);
  const touched = changes.filter((c) => SENSITIVE.test(c.path)).map((c) => c.path); if (touched.length) reasons.push(`it edits a CI, secret or lock file (${touched.slice(0, 2).join(', ')})`);
  const lines = changes.reduce((n, c) => n + lineDelta(before[c.path] ?? null, c.content), 0);
  if (lines > FIX_LIMITS.autoLines) reasons.push(`it changes about ${lines} lines (the automatic limit is ${FIX_LIMITS.autoLines})`);
  return { ok: reasons.length === 0, reasons };
}

/** The reviewer agent's answer: `{"verdict":"ok"|"revise","problems":[…]}`. An answer that cannot be read is inconclusive, not a rejection. */
export function parseVerdict(text: string): { ok: boolean; problems: string[]; inconclusive: boolean } {
  const candidates = [...text.matchAll(/```json\s*([\s\S]*?)```/gi)].map((m) => m[1]); const bare = text.match(/\{[\s\S]*\}/); if (bare) candidates.push(bare[0]);
  for (const raw of candidates.reverse()) {
    try {
      const j = JSON.parse(raw) as { verdict?: unknown; problems?: unknown };
      const problems = Array.isArray(j.problems) ? j.problems.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim().slice(0, 300)).slice(0, 6) : [];
      if (j.verdict === 'ok') return { ok: true, problems: [], inconclusive: false };
      if (j.verdict === 'revise') return { ok: false, problems: problems.length ? problems : ['The reviewer asked for a revision without saying what to change.'], inconclusive: false };
    } catch { /* try the next candidate */ }
  }
  return { ok: true, problems: [], inconclusive: true };
}

/** Earlier changes of the same fix, as short diffs, so the next file is written to agree with them. */
export function priorChangesText(changes: { path: string }[], diffs: Record<string, string[]>, max = 2_500): string {
  if (!changes.length) return '';
  const text = changes.map((c) => `--- ${c.path}\n${(diffs[c.path] ?? ['(deleted)']).slice(0, 30).join('\n')}`).join('\n\n');
  return `\n\nChanges already made in this fix (stay consistent with them):\n${text.slice(0, max)}`;
}

/** A commit message with a short subject taken from the first line of the error. */
export function commitMessage(f: { title: string; error: string }, paths: string[]): string {
  const first = f.error.split('\n').map((l) => l.replace(/^\d{2}:\d{2}:\d{2}\.\d{3}\s/, '').trim()).find((l) => l && !/^…$/.test(l)) ?? 'build failure';
  const subject = `fix(build): ${first.replace(/\s+/g, ' ').slice(0, 64)}`;
  return `${subject}\n\nAutomatic fix by PotHub for ${f.title}.\n\nFiles:\n${paths.slice(0, 12).map((p) => `- ${p}`).join('\n')}${paths.length > 12 ? `\n- … ${paths.length - 12} more` : ''}\n`;
}
