import { describe, expect, it } from 'vitest';
import { normalizeBranchName, resolveExistingBranch } from './branchResolution';

describe('branch resolution', () => {
  it('trims branch names and removes a persisted refs/heads prefix', () => {
    expect(normalizeBranchName('  refs/heads/main  ')).toBe('main');
    expect(normalizeBranchName('feature/mobile-fix')).toBe('feature/mobile-fix');
  });

  it('accepts only an exact branch present in the live remote list', () => {
    expect(resolveExistingBranch('main', ['main', 'develop'])).toBe('main');
    expect(resolveExistingBranch('feature/mobile-fix', ['main', 'feature/mobile-fix'])).toBe('feature/mobile-fix');
    expect(resolveExistingBranch('deleted-branch', ['main', 'develop'])).toBeNull();
    expect(resolveExistingBranch('', ['main'])).toBeNull();
  });
});
