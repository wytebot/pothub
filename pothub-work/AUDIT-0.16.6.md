# PotHub 0.16.6 continuation audit

| File/area | Issue / work | Status |
|---|---|---|
| `src/ui/Dialog.tsx` | Central promise dialog; focus handling, Escape, backdrop and prompt default | Implemented; runtime not verified |
| `scripts/check-native-dialogs.mjs` | Prevent native browser popup regression | Implemented; script passed |
| `src/pages/Codelab.tsx` | Native confirmations/prompts replaced | Implemented; runtime not verified |
| `src/ui/ChatHistory.tsx`, `CloudSync.tsx`, `Home.tsx`, `Storage.tsx`, `App.tsx` | Native popup replacements | Implemented; runtime not verified |
| `src/repo/GithubTab.tsx`, `AnalyzePanel.tsx`, `VercelTab.tsx` | Confirmations moved to in-app dialogs | Implemented; runtime not verified |
| `src/pages/GithubBackend.tsx`, `src/repo/github.ts` | GitHub environment APIs and UI; env secrets encrypted with libsodium sealed box | Implemented; live API not verified |
| `src/pages/VercelBackend.tsx` | Modal CRUD, token paste, search, masking and .env import | Implemented; live API not verified |
| `src/repo/envImport.ts` | Shared parser with line errors | Implemented and tests authored; Vitest blocked |
| `src/repo/sealedBox.ts` | Remove unlisted dependencies and use declared libsodium wrapper | Implemented; tests authored; runtime blocked |
| `src/agent/search.ts` | Multi-query heuristic rewriting/dedupe/ranking | Implemented; tests authored |
| `server/src/crawl.ts` | Robots rules and sitemap discovery with public URL validation | Implemented; tests/runtime blocked |
| `sandbox/runner/images/node/pothub-check.sh` | Add typecheck/raw-import validation when scripts exist | Implemented; Docker runner not verified |
| Billing | Existing Flutterwave V3 code still exists in `api/billing/[action].js` and `server/src/billing.ts` | V4 blocked: official docs retrieval unavailable |

## Deployment inventory
- 8 deployable API entry points (excluding `_lib` and test files). `vercel.json` JSON parse passed; no explicit routes/functions array. Account plan/quota not available for verification.

## Checks attempted
- `npm install`: timed out due unavailable/slow package registry access.
- `npm run build`/`npm test`: not executable with missing dependencies.
- `tsc --noEmit`: blocked by missing `vite/client` types.
- TypeScript/TSX syntax parser across `src`, `server/src`, `sandbox/runner/src`: passed.
- `node scripts/check-native-dialogs.mjs`: passed.
