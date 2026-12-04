/** Branch-name normalization and exact live-list validation for persisted workspaces. */
export function normalizeBranchName(value: string): string {
  return String(value || '').trim().replace(/^refs\/heads\//, '');
}

export function resolveExistingBranch(value: string, remoteBranches: string[]): string | null {
  const branch = normalizeBranchName(value);
  if (!branch) return null;
  return remoteBranches.includes(branch) ? branch : null;
}
