// Gives a chat message access to the repositories tagged in it: the repository's name and account, its file list,
// and the files the question points at. The material goes in as text files marked "=== path ===", which the chat already reads in parts when large.
import { github, getTree, readBlobText, type Repo } from './github';
import { getMeta, setMeta } from '../storage/db';
import { IGNORED, CONFIG_FILES } from './imports';
import type { Attachment } from '../agent/attachments';
import type { Tag } from './tags';

const STOP = new Set(['the', 'and', 'for', 'with', 'this', 'that', 'what', 'why', 'how', 'can', 'you', 'please', 'fix', 'repo', 'repository', 'file', 'files', 'code', 'make', 'add', 'update', 'change', 'from', 'into', 'about', 'have', 'does', 'not', 'are', 'was', 'its', 'any', 'all', 'our', 'your', 'my', 'me', 'it', 'is', 'in', 'on', 'of', 'to', 'a', 'an']);
const READ_LIMIT = 8 * 1024 * 1024; // one file larger than this is listed, not read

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

// Interactive, resumable repository reading for chat. Only one bounded chunk is fetched per user turn.
export const REPO_READING_CHUNK_CHARS = 20_000;
export const REPO_READING_STATE_PREFIX = 'monygist.repo-reading.v1:';
export interface RepoReadingFile { path: string; sha: string; size: number }
export interface RepoReadingPlan {
  repo: string; branch: string; private: boolean; truncated: boolean;
  files: RepoReadingFile[]; fileIndex: number; fileOffset: number;
  excluded: string[]; totalBytes: number;
}
export interface RepoReadingState {
  version: 2; chatId: string; question: string; repos: RepoReadingPlan[];
  repoIndex: number; chunkNumber: number; notes: string[];
  pendingChunk: number | null; startedAt: number; complete: boolean;
  checkpoint: { repoIndex: number; cursors: { fileIndex: number; fileOffset: number }[] } | null;
}
export interface RepoReadingChunk {
  attachment: Attachment; state: RepoReadingState; chunkNumber: number;
  totalFiles: number; filesVisited: number; hasMore: boolean;
  chunkPaths: string[]; repoLabel: string; estimatedTotalBytes: number;
}
const stateKey = (chatId: string) => `${REPO_READING_STATE_PREFIX}${chatId}`;
export const getRepoReadingState = (chatId: string) => getMeta<RepoReadingState>(stateKey(chatId));
export const saveRepoReadingState = (state: RepoReadingState) => setMeta(stateKey(state.chatId), state);
export const clearRepoReadingState = async (chatId: string) => { const { delMeta } = await import('../storage/db'); await delMeta(stateKey(chatId)); };

/** Create a prioritized manifest. No file bodies are downloaded during this planning pass. */
export async function startRepoReading(token: string, chatId: string, tags: Tag[], question: string, signal?: AbortSignal): Promise<RepoReadingState> {
  const repos: RepoReadingPlan[] = [];
  for (const tag of tags.slice(0, 3)) {
    if (signal?.aborted) throw new Error('Cancelled.');
    const info = await github<Repo>(token, `/repos/${tag.repo}`);
    const branch = tag.branch || info.default_branch;
    const { tree, truncated } = await getTree(token, tag.repo, branch);
    const eligible = tree.filter(t => !IGNORED.test(t.path));
    const tooBig = eligible.filter(t => (t.size ?? 0) > READ_LIMIT);
    const readable = eligible.filter(t => (t.size ?? 0) <= READ_LIMIT);
    const ranked = rankFiles(readable.map(f => f.path), question).map(r => r.path);
    const orientation = ['README.md','package.json','tsconfig.json','vite.config.ts','next.config.js','next.config.ts','src/main.tsx','src/main.ts','src/App.tsx','app/page.tsx','src/app/page.tsx'].filter(p => readable.some(f => f.path === p));
    const ordered = [...new Set([...ranked, ...orientation, ...readable.map(f => f.path)])];
    const byPath = new Map(readable.map(f => [f.path, f]));
    repos.push({ repo: tag.repo, branch, private: !!info.private, truncated,
      files: ordered.map(path => { const f = byPath.get(path)!; return { path, sha: f.sha, size: f.size ?? 0 }; }),
      fileIndex: 0, fileOffset: 0, excluded: tooBig.map(t => `${t.path} (over ${READ_LIMIT/1024/1024} MB)`),
      totalBytes: readable.reduce((n,f)=>n+(f.size??0),0) });
  }
  const state: RepoReadingState = { version:2, chatId, question, repos, repoIndex:0, chunkNumber:0, notes:[], pendingChunk:null, startedAt:Date.now(), complete:false, checkpoint:null };
  await saveRepoReadingState(state);
  return state;
}

/** Read the next bounded piece, advancing the saved cursor without dropping large individual files. */
export async function readNextRepoReadingChunk(token: string, input: RepoReadingState, signal?: AbortSignal): Promise<RepoReadingChunk> {
  const state: RepoReadingState = structuredClone(input);
  state.checkpoint = { repoIndex: state.repoIndex, cursors: state.repos.map(r=>({fileIndex:r.fileIndex,fileOffset:r.fileOffset})) };
  const blocks: string[] = [ ]; const paths: string[] = []; let budget = REPO_READING_CHUNK_CHARS;
  const totalFiles = state.repos.reduce((n,r)=>n+r.files.length,0);
  let filesVisited = state.repos.reduce((n,r)=>n+r.fileIndex,0);
  while (budget > 500 && state.repoIndex < state.repos.length) {
    if (signal?.aborted) throw new Error('Cancelled.');
    const repo = state.repos[state.repoIndex];
    if (repo.fileIndex >= repo.files.length) { state.repoIndex++; continue; }
    const file = repo.files[repo.fileIndex];
    const text = await readBlobText(token, repo.repo, file.sha);
    if (text === null) { repo.fileIndex++; repo.fileOffset=0; filesVisited++; continue; }
    const header = `### Repository ${repo.repo} (${repo.branch})\n### File ${file.path}\n`;
    const maxPiece = Math.max(1200, Math.min(15_000, budget-header.length-30));
    if (budget <= header.length+500 && blocks.length) break;
    const start = Math.min(repo.fileOffset, text.length);
    const piece = text.slice(start, start+maxPiece);
    if (!piece.length) { repo.fileIndex++; repo.fileOffset=0; filesVisited++; continue; }
    const moreInFile = start+piece.length < text.length;
    blocks.push(`${header}${moreInFile ? `(continued; characters ${start+1}-${start+piece.length} of ${text.length})\n` : ''}\n${piece}`);
    paths.push(`${repo.repo}:${file.path}`);
    budget -= header.length+piece.length+40;
    if (moreInFile) { repo.fileOffset = start+piece.length; break; }
    repo.fileIndex++; repo.fileOffset=0; filesVisited++;
  }
  state.chunkNumber++;
  state.complete = state.repoIndex >= state.repos.length;
  state.pendingChunk = state.chunkNumber;
  await saveRepoReadingState(state);
  filesVisited = state.repos.reduce((n,r)=>n+r.fileIndex+(r.fileOffset>0?1:0),0);
  const allBytes=state.repos.reduce((n,r)=>n+r.totalBytes,0);
  const repoLabel=state.repos.map(r=>`@${r.repo}`).join(', ');
  const remainingPaths=state.repos.flatMap((r,ri)=>r.files.slice(ri===state.repoIndex?r.fileIndex+(r.fileOffset>0?1:0):r.fileIndex).map(f=>`${r.repo}:${f.path}`));
  const remainingList=remainingPaths.slice(0,60).join('\n').slice(0,5_500)+(remainingPaths.length>60?`\n… and ${remainingPaths.length-60} more paths`:'');
  const excluded=state.repos.flatMap(r=>r.excluded.map(p=>`${r.repo}:${p}`));
  const treeWarning=state.repos.some(r=>r.truncated)?'\nWarning: GitHub returned a truncated repository tree; the manifest may not include every file.\n':'';
  const content = `Repository reading chunk ${state.chunkNumber}\n${repoLabel}${treeWarning}\nFiles visited so far: ${Math.min(filesVisited,totalFiles)} of ${totalFiles}\nFiles included in this chunk: ${paths.join('\n')}\n${state.complete ? 'Repository reading is complete.' : 'More repository material remains; ask the user to Continue.'}\n\nRemaining path candidates (prioritize relevant ones based on the issue and prior findings):\n${remainingList||'(none)'}\n${excluded.length?`\nExcluded/unreadable candidates:\n${excluded.slice(0,60).join('\n').slice(0,3_500)}`:''}\n\n${blocks.join('\n\n')}`;
  const attachment=textFile(`repo-reading-chunk-${state.chunkNumber}.txt`,content);
  return { attachment, state, chunkNumber:state.chunkNumber, totalFiles, filesVisited:Math.min(filesVisited,totalFiles), hasMore:!state.complete, chunkPaths:paths, repoLabel, estimatedTotalBytes:allBytes };
}

/** Persist compact per-chunk findings so old discoveries survive long conversations and history-window trimming. */
export async function appendRepoReadingNote(chatId: string, chunkNumber: number, answer: string): Promise<void> {
  const state = await getRepoReadingState(chatId); if (!state || state.pendingChunk !== chunkNumber) return;
  const compactAnswer=answer.length<=1800?answer:`${answer.slice(0,1400)}\n\n[Middle details omitted from persistent summary]\n\n${answer.slice(-350)}`;
  let notes=[...state.notes, `Chunk ${chunkNumber} findings:\n${compactAnswer}`];
  if(notes.length>8){ const older=notes.slice(0,notes.length-7).join('\n\n'); notes=[`Earlier chunks consolidated:\n${older.slice(0,2500)}`,...notes.slice(-7)]; }
  const nextState = { ...state, notes, pendingChunk:null, checkpoint:null };
  // Let the assistant's findings/path recommendations steer the unread portion of the manifest.
  for (let ri=nextState.repoIndex; ri<nextState.repos.length; ri++) {
    const repo=nextState.repos[ri]; const start=ri===nextState.repoIndex ? repo.fileIndex+(repo.fileOffset>0?1:0) : repo.fileIndex;
    const prefix=repo.files.slice(0,start); const tail=repo.files.slice(start);
    const ranked=rankFiles(tail.map(f=>f.path), `${nextState.question}\n${answer}`).map(x=>x.path);
    const byPath=new Map(tail.map(f=>[f.path,f])); repo.files=[...prefix,...ranked.map(path=>byPath.get(path)!).filter(Boolean)];
  }
  await saveRepoReadingState(nextState);
}


/** Roll back the cursor when a chunk's model request failed so Continue retries, rather than skips, that material. */
export async function rollbackRepoReadingChunk(chatId: string): Promise<RepoReadingState | undefined> {
  const state=await getRepoReadingState(chatId); if(!state?.pendingChunk||!state.checkpoint)return state;
  const restored={...state,repoIndex:state.checkpoint.repoIndex,chunkNumber:Math.max(0,state.chunkNumber-1),pendingChunk:null,complete:false,checkpoint:null,
    repos:state.repos.map((r,i)=>({...r,fileIndex:state.checkpoint!.cursors[i]?.fileIndex??r.fileIndex,fileOffset:state.checkpoint!.cursors[i]?.fileOffset??0}))};
  await saveRepoReadingState(restored); return restored;
}
