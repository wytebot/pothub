# PotHub 0.16.4 Phase 0 audit (static inspection)

**Baseline limitation:** `npm install` could not complete because this execution environment cannot resolve `registry.npmjs.org` (DNS/network unavailable). As a result, the package-dependent `typecheck`, `build`, and `test` commands cannot be run here. The raw-import checker ran successfully.

| File / area | Problem found | Severity | Proposed fix / status |
|---|---|---:|---|
| `src/App.tsx` | Vercel Backend screen is not registered in the main route/menu despite a dedicated component existing; More is in the main navigation already but its persistence write can throw if storage is blocked. | High | Add a dedicated Vercel Backend main-menu route; guard More state persistence. |
| `src/pages/Deployments.tsx`, `src/repo/VercelTab.tsx`, `src/repo/vercel.ts`, `api/auth/vercel/[action].js` | Vercel OAuth / refresh / revoke flow remains active, contrary to PAT-only requirements. | High | Remove OAuth UI and endpoints; use verified personal access token only. |
| `src/repo/VercelTab.tsx` | Token connection is called “Connect” rather than a separate verify step; existing project-list call acts as verification but lacks clear scope/error wording. | Medium | Explicit Verify token flow, clear invalid/expired/permission errors. |
| `src/pages/VercelBackend.tsx` | Environment CRUD is inline rather than modal; lacks search/filter and bulk `.env` import. | Medium | Redesign with modals, search/filter and import. Not completed in this delivery. |
| `src/pages/GithubBackend.tsx` | Separate screen exists but lacks environment selector, search/filter, import and modal workflow; variable values are displayed directly. | High | Redesign as GitHub Environments; not completed in this delivery. |
| `src/pages/Codelab.tsx`, `src/ui/ChatHistory.tsx`, `src/ui/CloudSync.tsx`, `src/pages/Storage.tsx`, `src/pages/GithubBackend.tsx`, `src/pages/VercelBackend.tsx`, `src/pages/Home.tsx`, `src/repo/GithubTab.tsx`, `src/repo/VercelTab.tsx`, `src/repo/AnalyzePanel.tsx` | Native `confirm`, `prompt`, or `alert` calls remain. | High | Replace with reusable in-app promise dialog system. Not completed in this delivery. |
| `src/pages/Deployments.tsx` | OAuth callback processing and UI state remain tied to Vercel OAuth. | High | Remove callback and rely on personal token. |
| `api/billing/[action].js`, `server/src/billing.ts`, `.env.example`, `server/.env.example` | Billing is Flutterwave v3 and uses `FLW_SECRET_KEY` / `FLW_WEBHOOK_HASH`; requested v4 is not implemented. | Critical | Official v4 docs could not be fetched (DNS unavailable); migration blocked pending verified docs. |
| `api/billing/[action].js` | Checkout references can be created repeatedly and no explicit expiry-state transition/replay record is visible in the inspected handler. | High | Add idempotency, transaction state machine and replay protection during v4 migration. |
| `src/agent`, `server/src`, `sandbox/runner` | Full agent, sandbox, crawling and end-to-end flow audit remains incomplete. | High | Requires dependency installation, execution tests and deeper review; not claimed verified. |
| `vercel.json` | Rewrites/header config inspected; no explicit API rewrites. 9 API handler files (excluding tests and `_lib`) were present in the input; the Vercel OAuth handler was removed during implementation, leaving 8. | Medium | Count is below commonly used 12-function Hobby cap, but actual deployment plan limits must be checked in Vercel. |

## Phase 3 design proposal (before implementation)

- Keep existing PotHub palette; centralize color, spacing, type, radius and elevation tokens for light/dark themes.
- Standardize headers, cards, tables, badges, tabs, skeletons, empty/error states and toasts.
- Reduce visible action count with progressive disclosure; use bottom sheets on mobile and safe-area padding.
- Require visible focus, keyboard operation, labelled controls and minimum 44px targets.

Only navigation/token screen adjustments were implemented in this work session; the full visual redesign is still outstanding.

## Commands

- `npm install`: **blocked**, registry DNS (`EAI_AGAIN`) unavailable.
- `npm run typecheck`: **not run**, dependencies/TypeScript compiler unavailable.
- `npm run build`: **not run**, dependencies unavailable.
- `npm test`: **not run**, Vitest unavailable.
- `npm run check:raw-imports`: **passed** — all `?raw` import targets exist.

## Environment verification limitations

Live Firebase authentication, GitHub OAuth/API, Vercel token scopes, deployed CORS, Android deep-link/back-button behavior, notifications, isolated sandbox execution, and payment/webhook flows were not exercised.

## Implemented during this pass

- Main navigation now includes **Vercel Backend** as a dedicated route; the GitHub backend route is labelled **GitHub Environments**.
- More-menu storage reads/writes are guarded.
- Vercel OAuth UI, callback processing and server handler removed; Vercel PAT is verified by project listing.
- Vercel PAT now uses the existing vault's encrypted IndexedDB on browser and Android secure storage on native.
- Added PAT verify/disconnect on the Vercel Backend page; Codelab connect screen copy reduced.
- Version bumped to 0.16.5 and changelog updated.

**Still outstanding:** custom promise dialog provider, all native-popup removal, full navigation redesign and GitHub/Vercel environment-management modal/search/import features, connect-everything automation, full agent loop/sandbox, search/crawl improvements, Flutterwave v4 and comprehensive testing. This is a partial implementation, not the full requested release.
