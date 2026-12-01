import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockGithub, mockGetTree, mockReadBlobText, meta } = vi.hoisted(() => ({
  mockGithub: vi.fn(), mockGetTree: vi.fn(), mockReadBlobText: vi.fn(), meta: new Map<string, unknown>(),
}));
vi.mock('./github', () => ({ github: (...a: unknown[]) => mockGithub(...a), getTree: (...a: unknown[]) => mockGetTree(...a), readBlobText: (...a: unknown[]) => mockReadBlobText(...a) }));
vi.mock('../storage/db', () => ({ getMeta: async (k: string) => meta.get(k), setMeta: async (k: string, v: unknown) => { meta.set(k,v); }, delMeta: async (k: string) => { meta.delete(k); } }));

import { startRepoReading, readNextRepoReadingChunk, getRepoReadingState, appendRepoReadingNote, rollbackRepoReadingChunk } from './context';

describe('resumable repository reading', () => {
  beforeEach(() => { meta.clear(); mockGithub.mockReset(); mockGetTree.mockReset(); mockReadBlobText.mockReset(); });
  it('reads oversized source files in bounded consecutive chunks and persists the cursor', async () => {
    const source = 'x'.repeat(91_000);
    mockGithub.mockResolvedValue({ full_name: 'owner/repo', default_branch: 'main', private: false });
    mockGetTree.mockResolvedValue({ truncated: false, tree: [
      { path: 'src/issue.ts', type: 'blob', sha: 'issue', size: source.length },
      { path: 'README.md', type: 'blob', sha: 'readme', size: 100 },
    ] });
    mockReadBlobText.mockImplementation(async (_token: string, _repo: string, sha: string) => sha === 'issue' ? source : '# readme');
    const state = await startRepoReading('token', 'chat-1', [{ repo: 'owner/repo', mode: 'once' }], 'issue.ts problem');
    const first = await readNextRepoReadingChunk('token', state);
    expect(first.hasMore).toBe(true);
    expect(first.attachment.name).toContain('chunk-1');
    const firstText = await first.attachment.blob.text();
    expect(firstText).toContain('characters 1-');
    const second = await readNextRepoReadingChunk('token', first.state);
    expect(second.hasMore).toBe(true);
    expect(await second.attachment.blob.text()).toContain('continued; characters');
    let next=second; let count=2;
    while(next.hasMore && count<10){next=await readNextRepoReadingChunk('token',next.state);count++;}
    expect(next.hasMore).toBe(false);
    expect(next.state.complete).toBe(true);
    expect(count).toBe(6);
    expect((await getRepoReadingState('chat-1'))?.chunkNumber).toBe(6);
  });
  it('stores findings across chunks for later continuation prompts', async () => {
    mockGithub.mockResolvedValue({ default_branch: 'main', private: false });
    mockGetTree.mockResolvedValue({ truncated: false, tree: [{ path: 'README.md', type: 'blob', sha: 'r', size: 10 }] });
    mockReadBlobText.mockResolvedValue('# project');
    const state = await startRepoReading('token', 'chat-notes', [{ repo: 'owner/repo', mode: 'once' }], 'what is this?');
    const chunk = await readNextRepoReadingChunk('token', state);
    await appendRepoReadingNote('chat-notes', chunk.chunkNumber, 'Finding: readme describes app purpose.');
    expect((await getRepoReadingState('chat-notes'))?.notes[0]).toContain('app purpose');
    expect((await getRepoReadingState('chat-notes'))?.pendingChunk).toBeNull();
  });
  it('rolls the cursor back after a failed request so a Continue retries that chunk', async () => {
    mockGithub.mockResolvedValue({ default_branch: 'main', private: false });
    mockGetTree.mockResolvedValue({ truncated: false, tree: [{ path: 'README.md', type: 'blob', sha: 'r', size: 10 }] });
    mockReadBlobText.mockResolvedValue('# project');
    const state = await startRepoReading('token', 'chat-retry', [{ repo: 'owner/repo', mode: 'once' }], 'what is this?');
    const chunk = await readNextRepoReadingChunk('token', state);
    const restored = await rollbackRepoReadingChunk('chat-retry');
    expect(restored?.chunkNumber).toBe(0);
    expect(restored?.pendingChunk).toBeNull();
    const retry = await readNextRepoReadingChunk('token', restored!);
    expect(retry.chunkNumber).toBe(chunk.chunkNumber);
  });
});
