import { describe, expect, it } from 'vitest';
import { toolAgentSafePath } from './toolAgent';

describe('tool agent workspace path safety', () => {
  it('accepts ordinary relative paths', () => {
    expect(toolAgentSafePath('src/app.ts')).toBe('src/app.ts');
    expect(toolAgentSafePath('docs/release-notes.md')).toBe('docs/release-notes.md');
  });
  it('rejects traversal, control characters, and malformed paths', () => {
    expect(toolAgentSafePath('../secret')).toBeNull();
    expect(toolAgentSafePath('a/../../secret')).toBeNull();
    expect(toolAgentSafePath('a//b')).toBeNull();
    expect(toolAgentSafePath('')).toBeNull();
    expect(toolAgentSafePath('file\u0000.txt')).toBeNull();
  });
  it('normalizes windows separators without allowing traversal', () => {
    expect(toolAgentSafePath('src\\App.tsx')).toBe('src/App.tsx');
    expect(toolAgentSafePath('..\\secret')).toBeNull();
  });
});
