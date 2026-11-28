// Gives a chat message access to the repositories tagged in it: the repository's name and account, its file list,
// and the files the question points at. The material goes in as text files marked "=== path ===", which the chat already reads in parts when large.
import { github, getTree, type Repo } from './github';
import { mapLimit } from '../agent/chunking';
import { IGNORED, CONFIG_FILES } from './imports';
import type { Attachment } from '../agent/attachments';
import type { Tag } from './tags';

const STOP = new Set(['the', 'and', 'for', 'with', 'this', 'that', 'what', 'why', 'how', 'can', 'you', 'please', 'fix', 'repo', 'repository', 'file', 'files', 'code', 'make', 'add', 'update', 'change', 'from', 'into', 'about', 'have', 'does', 'not', 'are', 'was', 'its', 'any', 'all', 'our', 'your', 'my', 'me', 'it', 'is', 'in', 'on', 'of', 'to', 'a', 'an']);
const READ_LIMIT = 8 * 1024 * 1024; // one file larger than this is listed, not read
const PART_CHARS = 18_000_000; // each attachment stays below the 25 MB per-file attachment limit
const READ_PARALLEL = 8;

export interface Scored { path: string; score: number }
/** Ranks repository files by how much the question points at them (named paths first, then words that appear in the path). */
export function rankFiles(paths: string[], question: string): Scored[] {
  const q = question.toLowerCase();
  const words = [...new Set(q.split(/[^a-z0-9_]+/).filter((w) => w.length >= 3 && !STOP.has(w)))];
  return paths.map((path) => {
    const p = path.toLowerCase(); const base = p.split('/').pop() ?? p; let score = 0;
    if (q.includes(p)) score += 100; else if (base.length > 3 && q.includes(base)) score += 60; else if (q.includes(base.replace(/\.[^.]+$/, '')) && base.replace(/\.[^.]+$/, '').length > 3) score += 25;
    for (const w of words) if (p.includes(w)) score += 4;
    if (/^readme\.md$/i.test(path)) score += 3;
    if (CONFIG_FILES.includes(path)) score += 3;
    if (/^src\/(?:main|app|index)\.[tj]sx?$/i.test(path)) score += 2;
    return { path, score };
  }).filter((s) => s.score > 0).sort((a, b) => b.score - a.score || a.path.length - b.path.length);
}

const textFile = (name: string, text: string): Attachment => {
  const blob = new Blob([text], { type: 'text/plain' });
  return { id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, name, mime: 'text/plain', size: blob.size, kind: 'text', blob };
};

export interface RepoContext { attachments: Attachment[]; label: string }

async function readBlob(token: string, full: string, sha: string): Promise<string | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const d = await github<{ content?: string; encoding?: string }>(token, `/repos/${full}/git/blobs/${sha}`);
      if (typeof d.content !== 'string') return null;
      const bytes = d.encoding === 'base64' ? Uint8Array.from(atob(d.content.replace(/\s/g, '')), (c) => c.charCodeAt(0)) : new TextEncoder().encode(d.content);
      if (bytes.includes(0)) return null; // binary
      return new TextDecoder().decode(bytes);
    } catch { /* retry once, then report the file as unreadable */ }
  }
  return null;
}

/** Reads every tagged repository completely (default or tagged branch): the full file list and the full text of every readable file, nothing shortened.
 *  Very large repositories are split over several attachments; the chat reads large attachments in parts, so nothing is dropped. */
export async function repoContext(token: string, tags: Tag[], question: string, signal?: AbortSignal): Promise<RepoContext> {
  const out: Attachment[] = [];
  for (const tag of tags.slice(0, 3)) {
    if (signal?.aborted) throw new Error('Cancelled.');
    const info = await github<Repo>(token, `/repos/${tag.repo}`);
    const branch = tag.branch || info.default_branch;
    const { tree, truncated } = await getTree(token, tag.repo, branch);
    const files = tree.filter((t) => !IGNORED.test(t.path));
    const tooBig = files.filter((t) => (t.size ?? 0) > READ_LIMIT);
    const readable = files.filter((t) => (t.size ?? 0) <= READ_LIMIT);
    // Order: files the question points at first, then orientation files, then everything else.
    const ranked = rankFiles(readable.map((f) => f.path), question).map((r) => r.path);
    const orientation = ['README.md', 'package.json', 'tsconfig.json', 'vite.config.ts', 'next.config.js', 'next.config.ts', 'src/main.tsx', 'src/main.ts', 'src/App.tsx', 'app/page.tsx', 'src/app/page.tsx'].filter((p) => readable.some((f) => f.path === p));
    const order = [...new Set([...ranked, ...orientation, ...readable.map((f) => f.path)])];
    const bySha = new Map(readable.map((f) => [f.path, f.sha]));
    const bodies = await mapLimit(order, READ_PARALLEL, async (path) => { if (signal?.aborted) throw new Error('Cancelled.'); return { path, text: await readBlob(token, tag.repo, bySha.get(path) as string) }; });
    const unreadable = bodies.filter((b) => b.text === null).map((b) => b.path);
    const included = bodies.filter((b) => b.text !== null);
    const listing = files.map((t) => t.path).join('\n');
    const notIncluded = [...tooBig.map((t) => `${t.path} (larger than ${READ_LIMIT / 1024 / 1024} MB, not read)`), ...unreadable.map((p) => `${p} (binary or unreadable)`)];
    const head = `Repository: ${tag.repo}\nAccount: ${tag.repo.split('/')[0]}\nName: ${tag.repo.split('/')[1]}\nBranch: ${branch}${info.private ? '\nVisibility: private' : ''}${truncated ? '\nNote: GitHub listed only part of this very large repository.' : ''}\nRead policy: every readable text file in this repository is included in full below, without shortening. Build output, dependency folders, lock files and binary assets are left out. Anything else that was not read is named under NOT INCLUDED.\nFiles included: ${included.length} of ${files.length}`;
    const tail = `${notIncluded.length ? `\n\n=== NOT INCLUDED ===\n${notIncluded.join('\n')}` : ''}`;
    // split into parts that each stay under the attachment size limit
    const parts: string[][] = [[]]; let size = 0;
    for (const b of included) { const block = `=== ${b.path} ===\n${b.text}`; if (size + block.length > PART_CHARS && parts[parts.length - 1].length) { parts.push([]); size = 0; } parts[parts.length - 1].push(block); size += block.length; }
    parts.forEach((blocks, n) => {
      const name = parts.length === 1 ? `repo-${tag.repo.replace('/', '-')}.txt` : `repo-${tag.repo.replace('/', '-')}-part${n + 1}of${parts.length}.txt`;
      out.push(textFile(name, `${head}${parts.length > 1 ? `\nPart ${n + 1} of ${parts.length}` : ''}\n\n${n === 0 ? `=== FILE LIST ===\n${listing}\n\n` : ''}${blocks.join('\n\n')}${n === parts.length - 1 ? tail : ''}`));
    });
  }
  return { attachments: out, label: `Repositories: ${tags.map((t) => `@${t.repo}`).join(', ')}` };
}
