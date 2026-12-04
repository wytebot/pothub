MonyGist recurring GitHub branch/commit fix

Copy these files into the matching paths in your repository:
- Codelab.tsx -> src/pages/Codelab.tsx
- github.ts -> src/repo/github.ts
- branchResolution.ts -> src/repo/branchResolution.ts
- branchResolution.test.ts -> src/repo/branchResolution.test.ts

What changed:
- Refreshes the complete remote branch list (paginated) before any commit writes.
- Validates saved branch names against the live repository branch list.
- Normalizes stale refs/heads/<name> values restored from older local workspace state.
- Reads the branch's current commit through GitHub's branch endpoint, with a Git References API fallback.
- Separates deleted/invisible branch errors from likely missing Contents read/write permission errors.
- Checks that the branch head has not moved before updating it, avoiding overwriting concurrent changes.
- Keeps staged changes intact when preflight fails; preserves already committed chunks if a later chunk fails.

Verification:
- Branch normalization and exact live-list matching assertions passed with Node 22.
- Static checks confirmed live branch refresh, branch existence guard, branch-head lookup, plural git/refs update endpoint, and staged-change preservation.
- Full TypeScript build and Vitest suite could not be run because dependency installation timed out in this environment. Run npm install, npm test, and npm run build before deployment.
