## 0.16.49 — Flutterwave v4 billing migration

- Replaced active Vercel and auxiliary server billing paths with Flutterwave v4 OAuth, environment-specific API hosts, direct-card orchestration, v4 charge retrieval, and webhook verification.
- Added browser-side AES-256-GCM encryption for card fields and explicit bank authorization handling for PIN, OTP, and AVS steps. Raw card values are not written to Firestore; payment plans/recurring billing are not created.
- Preserved existing Firestore Premium entitlements and one-time recovery/transfer records.
- Requires matching v4 Client ID, Client Secret, encryption key, webhook hash, and sandbox/production selection. Sandbox merchant transaction tests remain required before production.

# Changelog and audit notes

Consolidated from the former per-version notes (newest-first within each group is not guaranteed; search by version).

---

<!-- source: CHANGES.md -->
- **Fix & commit with 5 free fixes (0.16.46).** The Analyze panel's Fix button now writes the fix, has a second agent review the diffs, re-reads the branch and commits to the failing branch in one commit. Free accounts get 5 committed fixes (server-enforced, reserve/confirm/refund so a failed commit costs nothing); Premium is unlimited; the repair ZIP stays free and is the fallback. Added **Undo commit**, `/zip` and `/undo`, and the panel resets when a new failing build appears.
- **Fix quality.** Fixes are checked for hidden errors (suppression comments, `any`, loosened tsconfig), imports of missing files and damaged package.json; later files see earlier changes of the same fix; the reviewer's objections trigger one rewrite; sensitive or large changes (workflows, `.env`/lock files, over 8 files or ~600 lines, deleted tests) are never committed unread.
- **Lighter agent payloads.** Heavy files (minified, generated, data, archives, vendored folders, oversized files) are never sent; large files go as excerpts around the failing lines and are edited with search/replace blocks; analysis context is capped near 24k characters and the log tail at 8k, so most analyses take a single request.

- **GitHub commit preflight and 404 diagnostics (0.16.44).** Before uploading staged files, Codelab verifies the selected repository and push permission, then validates the selected branch ref. Missing/inaccessible branch errors are now actionable and state that staged files were not committed. Improved 404 hints distinguish private-repository access, branch refs, and Git object endpoints. Existing 20-file sequential commit chunks and partial-success preservation remain in place.
## 0.16.25 — resumable repository context and quota-safe analysis
- Tagged repository chat reads only a bounded first chunk, warns when the repository cannot fit in one request, and asks the user to Continue.
- Repository manifests, file cursors, chunk number, prior findings and completion status persist per chat in IndexedDB. Continue resumes after the last inspected content, including large files split across turns.
- Assistant findings steer the unread file order using its recommended paths; the next chunk shows candidates and progress.
- The final chunk consolidates previous findings and new evidence. A Continue button appears on the latest answer while reading remains incomplete.
- Failed model requests roll the cursor back so a Continue retries the same material instead of skipping it.
- Imported deployment-log chat analysis now uses the same resumable repo reader.
- Dedicated deployment Analyze/Fix workflow uses smaller 14k-character chunks, sequential reading/condensing, and less parallel pressure to reduce provider rate-limit spikes.

## 0.16.8 — Deployment freshness and monochrome app icon

- Build ID now includes a per-build stamp so redeploying the same commit still invalidates the deployment version check.
- Centralized production web service-worker registration and update handling.
- Added a manual deployed-update check and build ID display in About.
- Updated PWA SVG and raster icons to monochrome black/white to match the app theme.
- Full production build remains blocked until dependencies are installed; no live Vercel deployment was inspected from this environment.

## 0.16.7 — Deployment verification and rollback safeguards

- Pro Analyze/Fix now watches Vercel for a deployment matching the fix commit SHA when a Vercel PAT and repo/project mapping are available.
- If that matching deployment reaches ERROR or CANCELED, PotHub attempts a rollback commit restoring the pre-fix contents; it does not rollback on timeout or when the deployment cannot be matched.
- Added rollback helper and crawler retry tests.
- Crawler now retries one transient network/429/5xx response and limits page-fetch concurrency to four.
- Flutterwave V4, tool-driven autonomous agent, live terminal streaming and advanced JS/PDF crawler fallback remain blocked/incomplete; see release audit.
- npm registry DNS is unavailable in this environment; full build and Vitest verification could not be completed.

## 0.16.5 — Navigation and Vercel PAT cleanup

- Added a dedicated Vercel Backend route in the main navigation and renamed GitHub Backend to GitHub Environments.
- More-menu preference persistence now fails safely when browser storage is unavailable.
- Removed Vercel OAuth from the app and API; Vercel now uses personal access tokens verified before saving.
- Added a dedicated Vercel Backend token verification and disconnect flow.
- Added Phase 0 audit findings. Build/test verification was blocked by DNS/network unavailable to npm.

## Codelab redesign (0.12.0)

- Codelab is now three screens: Repos (continue card, stats, filter chips, repo cards, new repo), Workspace (folder/file tree with expandable folders, horizontal tool bar, commit bar) and Editor (opens inside the workspace with the editing tool bar and file tabs).
- Vercel, GitHub, branches, pull requests, quality, sandbox, export, settings, add license and delete actions moved into one more menu.
- Wired to the existing GitHub, staging, commit, sandbox and Capacitor logic; no behavior was removed.
- Typechecked Codelab.tsx for syntax and unused variables only (dependencies are not installed here); run npm run build before deploying.

## Codelab tool navigation wiring

- Added dedicated workspace tool views for Files & editor, Branches, Pull request, Upload files, Copy/Export, Quality & review, Sandbox and Repository settings.
- Each tool view has a back-to-files action.
- Replaced the action-clutter toolbar with horizontally scrollable tool navigation on mobile.
- Added view-specific actions wired to existing GitHub/editor functions.
- Files/editor and terminal content are hidden while other tool views are active.
- Existing commit controls remain in the workspace and staged changes remain visible.
- Verified TSX transpilation syntax with global TypeScript transpiler (no diagnostics).
- Full typecheck and Vite build not run because dependencies are not installed.

## Build + home scroll fix
- Codelab.tsx: removed `repo?.id` comparison in the repo list (repo is narrowed to null there, TS2339) and wired `createFolder` to a "New folder" button beside "New file" (TS6133).
- styles.css: locked page-level scroll (html/body/#root/.shell); `.main` holding the chat home or welcome screen no longer scrolls, so only `.chat-thread` scrolls.

## 0.12.1
- Build: `VITE_FIREBASE_VAPID_KEY` (the public web-push key) was rejected by the public-env guard in `vite.config.ts` because its name ends in `_KEY`, so setting it in Vercel made `npm run build` fail with "Refusing to build". It is now allow-listed next to `VITE_FIREBASE_API_KEY` and documented in `.env.example`.
- Removed the unused duplicate `security/api.ts` at the project root (the app uses `src/security/api.ts`).
- Package layout: files sit at the zip root (no wrapping folder), so Vercel finds `package.json` at the repository root.

## 0.13.0 — Repositories: Vercel and GitHub deployment
- **Repositories page (replaced in 0.15.0 by Deployments).** Two header menus, *Vercel deployment* and *GitHub deployment*; the Codelab editor was removed in this version and returned in 0.15.0.
- **Vercel deployment.** Connect with a Vercel access token (kept on the device, sent only to the new `api/vercel/[action].js` bridge for the request). Two cards: *Build steps* (clone, install, build, deploy, with the one that failed) and *Error* (the first real failure in the build log). The **Analyze** button opens a popup chat that reads the failed build and the affected repository files with your configured models, explains the root cause and lists the affected files. **Fix** then writes the corrected files, checks them (no truncated or placeholder code, valid JSON, balanced brackets, no new secrets) and commits them to the branch in one commit, replacing the old files.
- **GitHub deployment.** The repository's deployments and workflow runs; for a failed run: Analyze, re-run failed jobs, open on GitHub. Analyze and Fix work the same way as on the Vercel page.
- **Large files are sent in chunks.** Repository material goes to the models in parts (30k characters each, two at a time) and is reduced to notes before the answer; if a provider still refuses a request as too large, the parts are halved and retried.
- **Ask MonyGist can read repositories.** Type `@` in the composer to open a list of your repositories. Each has two tick boxes: *Once* (the tag leaves after the message is sent) and *Keep* (stays until removed). The message carries the account and repository name, the file list and the files the question points at.
- **Terminal workflow.** The popup shows every step as terminal lines (`git ls-tree`, `git show`, `edit src/…`, `git commit && git push`) and accepts `/files`, `/log`, `/diff`, `/fix`, `/stop` and `/help`.

## 0.14.0 — Sign in with Vercel, fact-check fixes
- **Sign in with Vercel.** The Vercel menu now has a *Connect Vercel* button that uses your Vercel App's client id and secret (server variables `VERCEL_APP_CLIENT_ID` and `VERCEL_APP_CLIENT_SECRET`; callback `https://YOUR-DOMAIN/api/auth/vercel/callback`). PKCE (S256) is used, the code verifier stays in the browser tab, the secret stays in `api/auth/vercel/[action].js`, access tokens (1 hour) are renewed with the refresh token, and disconnecting revokes the token. A pasted access token still works under *Use an access token instead*. Note: Vercel documents the API permissions of Sign in with Vercel (the part that lets a token read deployments) as a private beta; if Vercel refuses the token, the page says so and the pasted token path keeps working.
- **Menu text.** Items in the collapsible *More* menu are larger (17px, taller tap targets).
- **Fact-check fixes.** AI Providers: Anthropic keys now point to platform.claude.com (the Claude Console); Together AI calls `api.together.ai/v1` as in its current docs; provider billing lines no longer say "MonyGist is free" (MonyGist has a Premium plan) and now say API usage is billed by the provider, not by MonyGist. Configured websites and Billing: "Pro" renamed to "Premium" everywhere users read it. Billing/Home/commit menu: "Codelab" replaced by "Repositories". Privacy Policy: new *Repositories (GitHub and Vercel)* section describing where tokens live and what is sent to AI providers. README: removed claims that no longer held (the Codelab editor, "token remains in memory", "no MonyGist GitHub backend", "five saved URLs on Free").
- **Fix.** Disconnecting GitHub on the Repositories page revokes a GitHub sign-in token again (0.13.0 only forgot it).

## 0.15.0 — Deployments page, Codelab restored
- **Codelab is back** as it was (repository list, editor workspace, staging, commits, sandbox preview, terminal), except that its AI hand-off buttons (Ask MonyGist, AI review of staged files) stay removed so chat lives only in Ask MonyGist.
- **New Deployments page** (menu and the + menu in Ask MonyGist). Two header menus, *GitHub deployment* and *Vercel deployment*. Each has two cards: *Build steps* and *Build logs* (failing lines marked, opening on the first failure). GitHub shows the chosen workflow run (latest by default) with its jobs and steps; Vercel shows the latest deployment of the chosen project.
- **Analyze** appears when a build failed and opens a large chat popup. A faded live timeline shows the agents (models) and terminal actions as they work (`git ls-tree`, `git show`, reading parts, writing the explanation), then an extensive explanation of the bug: what happened, root cause, evidence, affected files, why it breaks the build, how to fix it, how to confirm, how to prevent it. You can scroll while it writes; the view stops following when you scroll up.
- **Fix** appears after the explanation. It locates the affected files fresh from the branch, plans the change, writes the corrected code, checks it, commits it in one commit and shows a success message with the files and line counts. The same timeline runs through all five phases.
- Sign in with Vercel now returns to `/#/deployments`.

## MonyGist 0.16.2 (chat actions, crawl consent and project delivery)
- Prompt-aware provider/model routing, verified configured-site crawling, case-sensitive custom env-variable names and ordered comma model fallbacks.
- Chat-based confirmed GitHub Actions variables/workflow dispatch/run status and Vercel plain variable/deployment listing.
- Generated project ZIPs are commit-only in chat (no download control), with create/select GitHub repository and bounded binary-aware commits.
- Codelab editor and sandbox terminal tools expanded; continuity recall improved; appearance page removed while system theme remains.
- Full dependency-based build/tests remain pending because install timed out.

## 0.16.4 audit-fix patch
- Added a React crash boundary and global runtime error/rejection logging with non-blocking notification event.
- Background job start failures and missing job service now fall back to local generation with a short user note.
- Guest authentication accepts both legacy and MonyGist guest headers; CORS allows both.
- Site origin now uses VITE_SITE_ORIGIN/SITE_ORIGIN with the legacy default retained.
- Background polling now fails after repeated errors, uses backoff, and gives clear sign-in failures while retaining job ID.
- Automatic web search skips file-attached/repository-tagged requests and short command prompts.
- File packaging errors are handled after generation and preserve the generated answer.
- Vercel per-instance limiter prunes stale keys when the map grows.

## PWA, Vercel Backend and long-context handling
- PWA: enhanced manifest identity, standalone display modes, install prompt and offline fallback page/cache.
- Removed environment variable editor from Vercel deployment page; moved it to separate collapsible-menu Vercel Backend page.
- Added project environment variable list/create/update/delete endpoints, including secret/rotation entry flow and deployment targets.
- Repository/file chunking retained; input is unlimited at the composer level, provider limits are handled by chunk/continuation workflow.

- Expanded GitHub Actions repository environment UI to manage variables and encrypted secrets (create, edit, rotate, delete, refresh); redesigned controls and cards with non-pill corners.


### Integration persistence and deliberate disconnect (2026-11-27)
- GitHub OAuth disconnect now revokes before deleting local credentials; failed revocation preserves the saved token and connected state. PAT disconnect is confirmed and explains that provider-side revocation must be done manually.
- Vercel OAuth disconnect now requires successful revocation before removing the saved credential; failed revoke preserves it. PAT disconnect is confirmed and directs users to revoke at Vercel.
- Added explicit disconnect confirmation and visible post-disconnect status messages. Existing provider credentials and repository workspace drafts are not cleared by these disconnect flows.
- Invalid/expired GitHub credentials and failed Vercel refresh attempts no longer silently delete saved tokens; credentials remain until deliberate disconnect/removal.
- Codelab ZIP imports now merge by path: uploaded files replace matching repository paths, new files are added, untouched files remain; binary ZIP assets are staged as base64 for GitHub blob uploads, and duplicate ZIP paths are rejected before staging.
- Fixed Vercel Backend route icon to use an icon supported by the app's icon registry (resolves TS2322).
- Added a local TypeScript declaration for `libsodium-wrappers` (resolves TS7016 when type declarations are unavailable).
- Added copy-full-log buttons to GitHub and Vercel deployment log cards with success/error status feedback.

## Vercel build-log copy state fix
- `src/repo/VercelTab.tsx`: declare the `copyNote` state used by the Build Logs copy button, fixing TS2304 (`copyNote`/`setCopyNote` undefined).

- Replaced `libsodium-wrappers` with the bundled `libsodium-wrappers-sumo` package to resolve the Vercel Rollup failure for missing `libsodium.mjs`; updated GitHub secret encryption import and its declaration.

## 0.16.6 — Integration wiring and dialogs
- Connect-everything setup checklist with local status refresh.
- Reusable in-app dialogs replacing native browser popup calls; build/test guard.
- GitHub environment-scoped variable/secret management, search, masking and `.env` import.
- Vercel variable modals, search/masking, clipboard token paste and `.env` import.
- Shared `.env` parser tests; sealed box implementation now uses declared libsodium dependency.
- Multi-query search and crawler robots/sitemap improvements.
- Runner verification includes typecheck and raw-import script when present.
- Design tokens, light-system palette and larger touch targets.
- Flutterwave V4 remains blocked on official documentation retrieval.

## 0.16.9 — Persistent sandbox wiring (billing unchanged)
- Added Firebase-authenticated Pro API gateway for persistent sandbox session create/exec/close.
- Runner supports bounded, network-disabled persistent containers, owner-scoped sessions, streaming stdout/stderr, TTL cleanup and per-session command timeouts.
- Codelab terminal can create/close a remote session and run `remote <command>` plus quick test/build buttons.
- Flutterwave remains unchanged by request.
- Engineering Agent now uses a bounded read/search/write/run tool loop over an attached ZIP project; remote commands run in the isolated runner when configured, otherwise the agent reports tool unavailability and falls back.
- Optional JS-rendered crawl fallback supports a server-configured Browserless-compatible HTML endpoint; no browser credentials are sent to client.
- Tool agent now supports deletion directives and the merged validation ZIP applies them; oversized-source patch ZIPs include a deletion manifest for manual application.

## 0.16.10 — GitHub-hosted Cloud Agent completion (Flutterwave unchanged)

- Added repository-scoped provider/model/API-key setup UI for the MonyGist Cloud Agent.
- Automatically installs managed GitHub Actions workflow and agent script only when absent, checks existing repository agent configuration, and gives setup/permission guidance.
- Added dedicated cloud-agent run monitor with active polling, status/step/log detail, cancel and retry actions.
- Decodes GitHub job-log ZIP responses for in-app viewing.
- Cloud repair agent now supports safe file deletions, npm/pnpm/yarn, and project-aware checks for Node, Python, Flutter, Go, Rust, Gradle, Maven and PHP.
- Added conditional GitHub Actions toolchain setup and 14-day patch/summary artifact upload.
- Codelab `remote <command>` now uses GitHub Actions hosted jobs, polls status/steps/logs, and supports cancel/retry; persistent shell remains optional.
- Flutterwave remains unchanged. No separate VPS runner is required for this GitHub Actions cloud-agent flow.

---

<!-- source: AGENT-ENGINE-NOTES.md -->
## Pothub Engineering Agent Workflow

The Engineering Agent composer preset now activates a bounded three-stage model workflow:

1. **Plan** — review the task and available source context; produce a concise implementation plan, affected areas, risks, and verification checklist.
2. **Implement** — generate the requested changes using the plan and attached context. Requests complete code/file contents and minimal scope.
3. **Review** — a second pass reviews the implementation for regressions, conflicts, unsafe assumptions, and missing requirements, then returns the corrected final deliverable.


Intermediate stage outputs are kept out of the visible chat response. The app exposes progress using the existing compact task timeline. The flow checks for cancellation between stages, uses the existing bounded transient-error retry/fallback handling, and only streams the final review output to the user.


## Execution limitations

This workflow is a multi-pass model orchestration pipeline. It does **not** execute shell commands, run a real build/test suite, modify a local project directory, or provide filesystem rollback/checkpointing. The model is instructed not to claim these actions were performed. Actual sandboxed command execution and transactional project-file checkpoints require a separate execution service and isolated workspace; they are not simulated by this change.

## Isolated validation engine (added)

The Engineering Agent can now merge reviewed file blocks into a sanitized ZIP project and submit it to the Pothub API sandbox proxy. The proxy requires Firebase authentication, per-user rate limiting, and server-only runner credentials. A dedicated runner service is included at `sandbox/runner` and uses Docker to execute project checks in a disposable, resource-limited, no-network container. Checks are reported as pass/fail/skip; missing dependencies are never represented as passed. The patched ZIP is attached even when the remote runner is not configured, and the reply explicitly says validation was not run in that case.


The runner is **not active in production until it is separately deployed**. See `sandbox/runner/README.md`. Do not mount the Docker socket into the main API server; runner deployment must be on a dedicated host.

## 0.16.9 tool agent
Attached ZIP projects use a bounded 12-step JSON tool loop (list/read/search/write/delete/run/finish). File edits occur in a sanitized in-memory workspace. Commands use the authenticated isolated runner when available. The output is reviewed, deletion markers are applied to the merged sandbox ZIP, and validation remains explicit about missing runners/dependencies. This is still not native provider function calling, and no tool can modify the user's remote GitHub repo or local disk directly; the resulting ZIP/patch is delivered for review.

---

<!-- source: ANDROID-BUILDS-NO-FORGE-CONFIG.md -->
## Android App Builder: direct repository builds

The App Builder uses the GitHub connection already authorized in Codelab. Users select their repository and branch, configure APK/AAB output and optional app identity/version fields, and start a build. MonyGist installs or updates its Android workflow in the selected repository and dispatches it using the user's connected GitHub token.

There is no centralized Forge worker repository, worker branch, or dispatch-token environment-variable configuration. The build workflow, logs, and artifacts are in the user's selected GitHub repository Actions. Artifact downloads use the user's GitHub connection.

GitHub's `workflow` permission is needed to add or update the workflow file. If unavailable, MonyGist tells the user to reconnect GitHub and grant the permission. For release builds intended for Google Play, users must configure their own signing credentials in the repository; generated test signing does not replace their Play signing key.

---

<!-- source: AUDIT-0.16.4.md -->
## PotHub 0.16.4 Phase 0 audit (static inspection)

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

---

<!-- source: AUDIT-0.16.6.md -->
## PotHub 0.16.6 continuation audit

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

---

<!-- source: AUDIT-0.16.7.md -->
## PotHub 0.16.7 — Continuation Audit

## Implemented this pass
- `src/repo/flow.ts`: reverse patch helper `prepareRollback`.
- `src/repo/AnalyzePanel.tsx`: Vercel deployment watch by commit SHA; READY status; rollback commit after matching deployment ERROR/CANCELED; no rollback on timeout/no match.
- `src/repo/rollback.test.ts`: reverse patch test (modified file restored, newly created file deleted).
- `server/src/crawl.ts`: one bounded retry for network errors, 429 and 5xx; crawler page-fetch semaphore caps concurrent page fetches at four.
- `server/src/crawl.test.ts`: transient 503 retry test.
- `package.json`: version 0.16.7.

## Checks
- Search/crawl focused tests: PASS 15/15 (Node 22 `--experimental-strip-types`).
- Native popup guard: PASS.
- Raw imports: PASS.
- Global TypeScript transpile syntax check: PASS 163 files, 0 syntax diagnostics.
- `npm install`: timed out; DNS lookup to npm registry unavailable.
- `npm run typecheck`: BLOCKED because `vite/client` type definitions are absent.
- `npm run build`: BLOCKED due missing installed dependencies.
- `npm test`: BLOCKED; `vitest` not installed.
- Android/browser/API integrations and live rollback were not verified.

## Still incomplete
- Flutterwave V4 OAuth token cache, encrypted payment payload, webhook signature, transaction state machine, idempotency and V4 tests. Official docs could not be fetched; no speculative V4 code was added.
- Full tool-using agent loop: repo read/search/edit patch/run command/run tests/git diff tools, structured tool-call retry, configurable step budget, iterative verification.
- Persistent sandbox working sessions, multi-step shell and live terminal stream; currently runner remains isolated archive validation runner.
- Automated Analyze → Fix → Commit → Deploy → Verify remains partial; Vercel matching deployment watch/rollback only for Pro repair flow. GitHub Actions verification and rollback are not wired.
- Crawl JS-rendered fallback, PDF extraction, paywall/blocked handling and freshness scoring.

## Environment requirements
No new environment variables were introduced in 0.16.7. Existing Vercel PAT device storage and GitHub tokens are used. Existing Flutterwave V3 credentials must remain configured until a documented V4 migration can be verified.

---

<!-- source: AUDIT-0.16.8.md -->
## MonyGist 0.16.8 audit summary

## Addressed in this release
- Per-build deployment IDs prevent same-commit rebuilds from reusing a deployment freshness ID.
- App starts checking for a fresh deployment; visibility checks and two-minute polling detect updates.
- Service-worker registration is centralized and explicitly requests update.
- About route exposes deployed-version checking and build ID for troubleshooting.
- App icon family is monochrome to match dark/white app styling.
- 0.16.7 crawl reliability work remains included: bounded concurrency and transient retry.
- 0.16.7 Vercel Pro-fix verification/rollback attempt remains included.

## Verification
- Native-dialog guard: PASS.
- Raw-import target guard: PASS.
- Search/crawl tests (Node type stripping): 16/16 PASS.
- TypeScript syntax transpile (170 TS/TSX files): PASS, 0 syntax diagnostics.
- `npm run typecheck`: BLOCKED by missing `vite/client` types (dependencies not installed).
- `npm run build`: BLOCKED by same missing dependency; no Vite production build generated.
- No live Vercel deployment was checked, and this working tree has no Git remote.

## Remaining production work
- Full tool-based autonomous agent with real file read/write/run/test tools and iterative acceptance verification.
- Persistent multi-command sandbox sessions and stdout/stderr streaming.
- Advanced crawl fallbacks (JS rendering, PDF extraction and stronger blocked-site recovery).
- Flutterwave V4 migration; official V4 documentation could not be retrieved in this runtime, so API specifics are not guessed. Current billing integration remains as-is.
- Production live deployment, browser/Android verification, and dependency-enabled full test suite.

---

<!-- source: AUDIT-0.16.9.md -->
## 0.16.9 audit notes

Added persistent runner session routes and Codelab UI wiring. This provides real shell execution in a dedicated network-disabled container when the runner is deployed and configured. It does not claim the service is active in production by default. Flutterwave billing was deliberately left unchanged.

Validation planned: Node syntax checks, native-dialog/import guards, focused crawler/search tests, and TypeScript syntax-only transpilation. Full build/typecheck is dependency-blocked in this environment; no live Docker runner or Android/browser integration can be exercised here.

## Additional 0.16.9 wiring
- Tool-agent workspace includes explicit delete tool; reviewed project ZIP applies delete directives. Patch-only output includes `POTHUB-DELETIONS.md`.
- Runner session sync endpoint updates the workspace while retaining Node/pub caches; Codelab exposes Sync remote.
- JS-render fallback is optional and uses server-only Browserless-compatible endpoint/token. PDF extraction is not implemented in this release.

---

<!-- source: AUDIT-0.16.10.md -->
## 0.16.10 engineering audit

## Wired in source
- GitHub Actions Cloud Agent setup UI for provider/model/key configuration.
- Automatic install of managed workflow/script when missing; conflicting files are not overwritten.
- Dispatch prerequisite validation for provider, model and secret configuration.
- Cloud Agent run history, status polling, jobs/steps, downloadable-log decoding, cancel and retry controls.
- Agent script uses npm ci with lockfile; workflow mirrors the CI install/test/build gates.
- Patch bundle supports guarded deletion and updates/creates.

## Verification
- Node syntax check for managed agent script.
- TypeScript/TSX syntax transpilation checks for changed source files.
- Existing crawler/security focused tests are retained.
- Full npm typecheck/build/test requires dependencies and is environment-blocked when node_modules is not installed.
- GitHub workflow execution, provider API calls, repository permissions and commit/push have not been live tested.

## Not changed
- Flutterwave billing code and credentials.
- GitHub-hosted Actions compute architecture (no dedicated VPS runner).

---

<!-- source: BILLING-V4-BLOCKER.md -->
## Flutterwave V4 migration blocker

The requested V4 billing migration is not performed in this package. The task requires consulting Flutterwave's current official V4 documentation first. This work environment did not provide an external web retrieval tool, and package/network installation timed out. Migrating based on guessed endpoint shapes or undocumented encrypted-payload requirements would risk accepting invalid payments or granting Premium incorrectly.

The current billing handlers remain Flutterwave V3 and still use `FLW_SECRET_KEY` and `FLW_WEBHOOK_HASH`. Do not remove the V3 environment values or deploy a V4 configuration until the official docs have been reviewed and the migration/tests are completed.

Required V4 documentation review before implementation:
- OAuth2 client-credentials flow and token lifetime/refresh rules
- Exact encrypted payment payload structure and encryption requirements for `FLW_ENCRYPTION_KEY`
- V4 checkout/payment creation endpoint and redirect response
- Transaction verification endpoint and response fields
- Webhook signature/hash verification requirements
- Test-mode/production environment differences

## 2026-11-29 implementation status

Flutterwave V4 checkout migration remains blocked in this workspace because official docs could not be retrieved (DNS/network unavailable). V4 endpoint shapes, OAuth2 token request, encrypted payload schema, and webhook signature contract must not be guessed. Current V3 billing remains in place; no V4 migration is claimed. Before migration, review official V4 docs and test payment, verify, webhook, replay/idempotency, and Premium activation in sandbox.

---

<!-- source: BILLING-V4-FINDINGS.md -->
## Flutterwave v4 findings (checked 2026-11-29)

Official docs confirm: v4 auth is OAuth2 client-credentials (POST https://idp.flutterwave.com/realms/flutterwave/protocol/openid-connect/token); sandbox base https://developersandbox-api.flutterwave.com, production https://f4bexperience.flutterwave.com.

Flutterwave's documented hosted Checkout ("Standard") is still POST https://api.flutterwave.com/v3/payments with the v3 secret key. I found no v4 hosted-checkout endpoint. v4 payments are customer -> payment method -> charge; cards there need encrypted card data handled by your server (PCI scope), so a pure-v4 checkout is not recommended for MonyGist.

Third-party (not official) sources describe: webhook header `flutterwave-signature` = base64(HMAC-SHA256(raw body, secret hash)); verify with GET /charges/{id}. Confirm against the official webhook page before relying on it.

Recommended now: keep v3 hosted checkout, set FLW_SECRET_KEY, FLW_WEBHOOK_HASH, APP_ORIGIN, FIREBASE_SERVICE_ACCOUNT in Vercel, redeploy.

---

<!-- source: BUILD-FIX-0.16.39.md -->
## MonyGist 0.16.39 Vercel TypeScript build fix

Removed unused import/variables from `src/pages/ForgeBuild.tsx` that caused `tsc --noEmit` to fail:
- `github` import
- `versions` constant
- `clearDraft` and `loaded` from draft autosave tuple
- unused `error` state value (setter retained)
- `hasManifest` local

Mirrored in `pothub-work/src/pages/ForgeBuild.tsx`.

This patch addresses the six TS6133 diagnostics shown in the Vercel log. It does not claim the full production build is verified; redeploy to confirm.

---

<!-- source: CLOUD-AGENT-GITHUB-FLOW-0.16.10.md -->
## Cloud Agent GitHub flow setup

MonyGist uses GitHub Actions hosted runners. It does **not** require a separate VPS runner for cloud repair.

## App flow

1. A signed-in Pro user sends a code task with a GitHub repository tag.
2. MonyGist reads repository context for the chat response and starts background dispatch in parallel.
3. The client installs `.github/workflows/monygist-agent.yml` and `scripts/monygist-agent.mjs` only if missing. Existing conflicting worker files are never overwritten.
4. The client checks that repository Actions variables `MONYGIST_PROVIDER`, `MONYGIST_MODEL` and secret `MONYGIST_API_KEY` (or provider-specific key secret) exist.
5. The backend verifies Pro entitlement and dispatches `workflow_dispatch` to GitHub Actions.
6. The workflow uses GitHub-hosted Linux, gathers bounded tracked-file context, requests patch bundles from the configured AI provider, applies safe edits/deletions, installs dependencies, runs tests/build, and performs up to three repair cycles when checks fail.
7. On success, staged verified changes are committed and pushed to the dispatched branch.
8. A repair patch and summary artifact are uploaded for 14 days. Deployments → GitHub → MonyGist Cloud Agent shows recent run statuses, steps, logs, cancel and retry; active jobs are polled every 8 seconds.

## One-time repository setup

In Deployments → GitHub → select repository → **MonyGist Cloud Agent**:
- Choose AI provider.
- Enter provider model ID. A comma-separated model chain is supported for the same provider.
- Enter provider API key and save.

MonyGist stores the key as a sealed/encrypted GitHub Actions secret `MONYGIST_API_KEY`; the provider and model IDs are stored as repository Actions variables. GitHub does not return the secret after saving.

If automatic setup fails, the GitHub token needs repository Contents write (workflow/script installation), Actions workflow dispatch permission, and Actions variables/secrets write access. For a classic PAT, `repo` and `workflow` scopes are typically required; for fine-grained tokens, enable repository Contents read/write, Actions read/write, and Secrets/Variables write. Codelab remote command workflow installation also needs Contents write and dispatch needs Actions write; its command job itself is read-only and receives no provider secrets.

## Codelab remote command jobs

Codelab `remote <command>` dispatches the repo-installed `.github/workflows/monygist-codelab-command.yml` workflow on the selected branch. The command runs on an ephemeral GitHub-hosted runner, with read-only repository permissions and no project API-key secrets. The app polls status, steps, and job logs and exposes cancel/retry. The job workspace is the committed repository state; commit Codelab edits before dispatching. It is not a persistent terminal. The older persistent isolated shell is optional and requires its separate service only when users explicitly start that feature.

## Execution/verification limitations

- GitHub-hosted runners are ephemeral. This is not a persistent interactive shell.
- A run remains available when the user closes MonyGist.
- The app polls GitHub's workflow API for status and downloads job logs. It is not true live log streaming from the GitHub process.
- Jobs have a 20-minute workflow timeout and the AI repair loop is capped at three iterations.
- Network access during dependency installation/build is allowed by GitHub-hosted runner; project commands execute in the repository's job workspace.
- Branch protection can prevent direct pushes; a protected branch requires a suitable workflow/token configuration or manual PR workflow.
- Workflow and agent script are repository files; users should review the worker and protect their branches.
- Flutterwave is unchanged in this release.

---

<!-- source: CODELAB-0.9.0.md -->
## Pothub Codelab 0.9.0 — no-cost developer value

Codelab adds useful developer workflows without a hosted execution service or extra inference provider. AI calls use the user's configured BYOK model provider; any provider charges remain the user's responsibility.

## New workflow
- Review workspace: contextual AI review of opened/staged files (bounded 48,000-character context).
- Explain project: repository architecture, entry points, dependencies and run instructions.
- Create PR: GitHub API pull request from current branch to a selected target branch.
- Audit: offline heuristics for likely credentials, private-key strings, dynamic eval, DOM injection, shell execution patterns, HTTP links and TODO/FIXME markers.
- Check: JSON parse validation on opened/staged JSON plus the same audit checks and repository metadata hints.
- Sandbox terminal commands: `help`, `clear`, `pwd`, `ls [path]`, `cat [path]`, `git status`, `git diff [path]`, `npm run`, `preview [file.html]`, `run [file.js]`, `audit`, `check`.
- Preview: sandboxed HTML iframe. External resources may load inside the preview; the preview is isolated from the parent app.
- JS runner: JavaScript in a worker inside an opaque-origin sandboxed iframe; CSP blocks outbound connections; parent clears the iframe after four seconds. It has no Node APIs, shell, filesystem, npm install, or full browser DOM.

## Limits
The terminal is a command helper and sandbox runner, not a true shell or Linux environment. It does not run `npm install`, arbitrary shell commands, Docker, or native compilation. Static audit/check are heuristics and are not substitutes for compiler, tests, dependency scanning, or professional security review. Full dependency install, build, tests, Android build, and live GitHub integration remain unverified because npm dependency installation timed out in the build environment.

---

<!-- source: DEPLOYMENT-FIX.md -->
## Pothub v0.5.6 deployment correction

## Build-log fixes
- `src/agent/attachments.ts`: the compatibility parameter is named `_have` so TypeScript's `noUnusedParameters` does not fail the build.
- `src/models/text.ts`: removed the invalid `i--` in a non-indexed `for (;;)` retry loop. An empty interrupted round now waits for connectivity and retries the same round.
- `src/cloud/sync.ts`: this file is not present in this source tree, and there are no imports referencing it. The previous Vercel commit contained an obsolete cloud-sync module importing a nonexistent `mediaIndex`. When deploying this full source tree, delete that stale file from Git if it remains tracked; do not restore Google Drive sync or add a fake `mediaIndex` export.

## Web research policy
Every text response now attempts a web search before generation, including stable, creative, and explanatory prompts. Existing plan allowances remain in force: Free retains its current daily search limit; Premium remains unlimited. If the Free allowance is exhausted or the search service fails, Pothub explains that fresh web results were unavailable rather than pretending a search succeeded. Search result URLs are passed to the model with instructions to cite them and distinguish verified information from uncertainty.

## Deploy
1. Replace the repository contents with this complete source tree.
2. Confirm the obsolete `src/cloud/sync.ts` is deleted if it exists in the repository.
3. Deploy the frontend and server together so `/api/search` is available.
4. Run `npm install` and `npm run build` in CI/Vercel.
5. Review `npm audit` separately; do not run `npm audit fix --force` without reviewing breaking changes.

## Verification note
The source-level corrections are applied. A full TypeScript/Vite build could not be run in this environment because dependency installation timed out; CI must confirm the final build.

---

<!-- source: DEPLOYMENT-FRESHNESS-0.16.8.md -->
## Deployment freshness fix — 0.16.8


## What was corrected

The prior build ID used only `VERCEL_GIT_COMMIT_SHA` when available. Re-deploying the same commit could therefore leave the browser's update detector with the same identifier. The new ID includes the commit prefix (or `nogit`) and a build timestamp, so every build creates a fresh `/version.json` and service-worker cache namespace.

Service-worker registration is now centralized in `src/main.tsx`, with `updateViaCache: 'none'` and a registration update request. The duplicate registration in `src/platform/index.ts` is removed. The About page has a manual **Check for deployed updates** action and shows the build ID.

## Verify in Vercel after committing this release

1. Confirm the Vercel project's **Root Directory** is the repository root (the folder containing `package.json` and `vercel.json`).
2. Confirm the Production Branch matches the branch receiving this release.
3. Commit and push the complete 0.16.8 source ZIP contents to the intended Git repository. The working folder used to prepare this ZIP has no Git remote, so it cannot push or confirm the source commit itself.
4. Trigger a fresh Production deployment, not a Preview deployment.
5. Open `https://<your-domain>/version.json` and confirm the `id` changes for each deployment.
6. Open About in MonyGist and select **Check for deployed updates**. The page should reload only when the server reports a different build ID.
7. If the deployment still shows the old code, inspect the deployment's commit SHA and build logs. This release ZIP cannot determine which Git commit Vercel deployed without access to the linked repository/deployment.

No claim of a successful Vercel deployment is made by this source patch.

---

<!-- source: DEVELOPER-TOOLS-0.16.37-REAL-OUTPUTS.md -->
## Developer Tools result exports and real artifacts

Tool output download format selector: TXT, JSON, CSV, HTML, XML, Markdown, YAML, and HEX. JSON/CSV/XML/HTML/YAML/Markdown exports package or encode the original result. HEX exports the UTF-8 bytes of the result.

The Android keystore generator uses Web Crypto to generate an RSA signing keypair and a self-signed certificate locally. It can download the PKCS#8 private key and certificate as individual PEM files. It does not directly generate JKS or PKCS12 binary keystores; its OpenSSL and keytool instructions are required to convert the PEM artifacts into those keystore formats.

Codelab stages a single commit and uploads GitHub blobs in concurrent batches of up to 20 files. Each batch progress is displayed.

---

<!-- source: DEVELOPER-TOOLS-AND-FORGE-0.16.34.md -->
## MonyGist 0.16.34 — Developer Tools, terminal engines, and Forge free builds

## Developer Tools

- 50 searchable tools, with direct workspace search results and a tool detail view/back navigation.
- Local operations stay in the browser. Five AI tools call the user's configured Text provider and may use provider quota or incur provider charges.
- IndexedDB operation history retains up to 500 records; private-key, JWT, random-token, AES/HMAC, environment-redactor, and API-request inputs/outputs are excluded. Other history is also redacted for common secret patterns.
- Regex tests run in a timed Web Worker (800 ms timeout) to avoid freezing the main UI.
- HTML preview uses an empty sandbox; scripts are disabled.
- Android signing helper emits PEM key/certificate and conversion commands; it does not directly create JKS/PKCS12.

## Workspace search

- Search is available from the collapsible navigation drawer and top workspace bar. It indexes page names/descriptions/section keywords and all 50 tool entries, with up to 50 results shown.

## Codelab remote terminal

- Remote command jobs run on ephemeral GitHub-hosted Ubuntu runners; they are not a local OS shell or Android Termux. Commands and output are visible in Actions logs/artifacts. Do not paste secrets. Private-repository GitHub Actions minutes may be billable.
- Presets: Minimal, Termux-style CLI compatibility, Android SDK, Flutter, and Full (Java/Go/Rust/Flutter/Android SDK).
- Termux-style `pkg` maps to Ubuntu apt/apt-cache. It is a compatibility shim, not Termux. Packages are ephemeral.
- Android presets provision Android command-line tools, platform-tools, Android 35, and build-tools 35.0.0.
- The selected command preset applies to `remote <command>` GitHub jobs; the separate persistent sandbox uses its own runner profile.

## Forge successful-build quota

- Free users get 5 successful APK or APK+AAB build completions. Reservations for pending/running jobs reduce available slots; failed/cancelled jobs release reservations.
- Firestore quota is server-enforced per Firebase UID; free history is scoped to the user. Premium bypasses free quota and has web output.
- Vercel needs `FIREBASE_SERVICE_ACCOUNT` or `FIREBASE_SERVICE_ACCOUNT_JSON`; missing config fails closed. Worker workflow changes must be on the configured Forge repository's default branch.
- The UI now distinguishes completed successful builds from pending/running reservations when all slots are occupied.

## Audit verification

- TS/TSX parse diagnostics: passed for changed application files.
- Isolated type-check of DeveloperTools and ForgeBuild using dependency stubs: passed with strict checking except implicit-any disabled (real dependencies/types unavailable).
- Focused runtime smoke checks: timestamp milliseconds, CSS string-safe minification, RGB validation, curl command quoting, CSV duplicate-header rejection, history secret redaction, regex matching/zero-width handling: passed.
- Node API syntax, Vercel JSON, and GitHub Actions YAML parsing: passed.
- Duplicate root/nested project source snapshots were synchronized.
- Full dependency installation, real full-project TypeScript build, and unit tests remain unverified: npm registry access timed out and the offline cache does not contain required packages. No package-lock was generated.

---

<!-- source: DEVELOPER-TOOLS-AND-FORGE-0.16.35.md -->
## Developer Tools 0.16.35 follow-up

Fixed the broken internal Developer Tools route state and made Android signing helper discoverable as a featured Android Keystore Generator. Static information fallback page removed.

**Important:** this generator currently produces PEM key and certificate output plus OpenSSL/keytool commands to create PKCS12/JKS. It does not itself create a binary `.jks` or `.p12` file. Private material is generated locally and excluded from history.

---

<!-- source: FIXES.md -->
## Pothub 0.11.4 Google sign-in fix
- Root cause: `src/firebase.ts` created Auth with `initializeAuth()` and no `popupRedirectResolver`. Unlike `getAuth()`, it does not add one, so in the browser `signInWithRedirect()` and `getRedirectResult()` threw `auth/argument-error` and Google sign-in never started. The resolver (`browserPopupRedirectResolver`) is now passed on web; the Android WebView still gets none.
- Sign-in that returns without a user (cancelled, or Back from Google) no longer leaves the app loading for 45 s; it clears the pending flag and shows the signed-out page.
- Added readable messages for `auth/argument-error` and `auth/web-storage-unsupported`.
- Still required in Firebase/Google Cloud (not code): `pothub-self.vercel.app` under Authentication > Authorized domains, and `https://pothub-self.vercel.app/__/auth/handler` as an authorized redirect URI on the web OAuth client. The `/__/auth` rewrite in vercel.json is already correct.
- Not run here: `npm install`, `npm run build`, `npm test` (no network).

## Pothub 0.11.3 GitHub, backend variables and site tag
- GitHub: Connect GitHub no longer needs a Pothub sign-in (that is what showed "Your sign-in session has expired" to guests). GitHub's own login/account picker opens (`prompt=select_account`). The sign-in is checked against a state value kept in this browser tab.
- Disconnect now revokes Pothub's whole authorization on GitHub (`POST /api/github/oauth/revoke`, uses GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET), so connecting again starts at GitHub's login/authorize page. Personal access tokens are only forgotten here and the notice says how to delete them.
- Backend variables: the fixed POTHUB_* list and the "Copy variable names" button are gone. You type the names of the variables you made, and "Add another set of variables" connects several providers or keys on one backend. The names travel with each connection; the server reads only plain names and refuses platform ones (VERCEL_, GITHUB_, FIREBASE_ ...). Empty names keep the old defaults, so existing backends still work.
- Site tag: "Preparing your tag…" no longer hangs. Guests get a tag (browser-made id), signed-in people keep theirs, a failure shows its reason with a Try again button, and the app waits for the saved Google sign-in to be restored before deciding someone is signed out.
- `gateway-reference.ts` was a copy of `gatewayRef.ts`; it now re-exports it.
- Not run here: `npm install`, `npm run build`, `npm test`. Server logic was exercised directly in Node.

## Pothub 0.11.2 build fix and code capacity
- Build: added the missing `chevron-down` and `external-link` icons used by `src/ui/Sources.tsx` (TS2322 on Vercel). `src/ui/Icon.test.ts` now fails if any `<Icon name>` is not in the icon set.
- Code capacity: code and ZIP jobs now ask for a long reply (Anthropic 32,000 tokens, Gemini 32,768; OpenAI-style providers keep their large defaults). Anthropic's general default rose from 8,192 to 16,384.
- Code prompt: models now re-check imports, typed string values (icons, variants, routes) and cross-file references before finishing, and work in dependency order.
- Not run here: `npm install`, `npm run build`, `npm test` (no network). Run them before deploying.

## Pothub continuity and GitHub artifact commit
- Generated artifacts now persist in IndexedDB across chat reloads and can be recovered/downloaded from the message card.
- Continuity prompts can retrieve recent relevant chats and locally saved generated artifact text for correction without re-upload.
- Generated file cards now include a GitHub commit picker: select repository, branch, message and commit extracted text files.
- GitHub OAuth token is retained for the current browser session and Codelab auto-reconnects; OAuth state expiry is extended to 30 minutes.
- Binary ZIP contents are skipped by the GitHub text API commit flow; this workflow is not a replacement for Git LFS.
- Run `npm install`, `npm run build`, and `npm test` before deploying. Dependency install could not be completed in this environment.

## Durable engineering agent + remote completion notifications

- Engineering-agent plan/implement/review requests now use the durable server worker when `VITE_API_URL` is configured, except project ZIP requests that must remain local for sandbox/patch delivery.
- Agent intermediate stages are kept private; only the reviewed final stage is returned to the job status endpoint.
- The server can run API + worker together via `cd server && npm install && npm start` on a persistent host. This is not a Vercel serverless function; a long-lived host must run it.
- Remote FCM completion notifications are wired to opted-in web/PWA and Android tokens. Add `VITE_FIREBASE_VAPID_KEY` to the frontend build environment for web push. Firebase Admin credentials must be configured on the server. Android builds must run `npm install && npx cap sync android` after the Push Notifications plugin is added.
- Full build and closed-app push delivery are not verified in this environment because dependencies were unavailable.

---

<!-- source: GITHUB-COMMIT-FIX-0.16.44.md -->
## GitHub commit reliability fix — 0.16.44

- Codelab commit flow preflights repository identity, push access and branch existence before uploading staged content.
- Shared `commitFiles()` now applies the same repository identity and push-access preflight so non-Codelab commit callers receive consistent protection.
- Added clearer branch-not-found/access diagnostics before any file writes. When branch ref lookup returns 404, staged changes are preserved and the error explicitly says no staged files were committed.
- Improved GitHub 404 hints to distinguish branch refs, repository/tree/commit access, and general private-repository access problems.
- Retains the existing 20-file sequential chunk commit behavior. If an error occurs after completed chunks, committed chunks remain accounted for and the uncommitted remainder stays staged.

## Verification

Type-check/build could not run in this environment because dependencies are not installed and `npm install` timed out. The fix is source-reviewed but not build-verified here.

---

<!-- source: IMPLEMENTATION-0.16.31-NOTES.md -->
## MonyGist 0.16.31 — Developer Workspace kickoff

## Implemented in this first working pass
- Replaced the general AI chat landing page with a focused developer workspace dashboard linking the existing product areas.
- Removed the chat-history rail from the primary navigation.
- Removed the generated-file auto-commit UI from the former chat surface; Codelab's explicit manual staging/commit workflow remains.
- Added a Codelab Developer Toolbox page: JSON format/minify/validate, Base64 encode/decode, URL encode/decode, JWT header/payload decoding (no signature verification), SHA-256, UUID generation, regex tester, and Android signing password/keytool guidance.
- Kept AI Providers, Billing, Configured Websites, Deployments/AI log analysis, GitHub Environment, Vercel Backend, and Codelab routes in place.
- Responsive dashboard and toolbox styling added for mobile and desktop layouts.

## Verification
- `node scripts/check-native-dialogs.mjs` passed.
- Full TypeScript/Vite build was not run: dependency installation timed out in this environment and `node_modules` is unavailable.
- Android signing utility does not create a JKS file; it generates a random password and gives a local `keytool` command. Actual keystore generation must run in Android/JDK tooling.

## Remaining scope (not claimed complete)
- Android App Builder multi-engine (TWA/Bubblewrap, Capacitor, other engines), workflow integration/permission auto-wiring and deterministic compatibility checks.
- Build job lifecycle, steps/logs, artifact storage/download UX, secure signing upload/generation and validation.
- IndexedDB migration of suitable local app data (Codelab workspace currently still has legacy local storage persistence); server storage limited to explicitly necessary shared operations.
- Additional Codelab utilities, search, testing, and a dependency-enabled build/audit of preserved integrations.

---

<!-- source: MONYGIST-0.16.2-CHANGELOG.md -->
## MonyGist 0.16.2

## Wired features
- Prompt-aware model routing: quality-ranked providers/models for code, production, security, debugging, audit, verification and research; speed-first for brief/simple requests. Explicit model selections are honored and provider/model fallback remains available.
- Web research reads top results and follows relevant links. It also crawls up to two configured sites only when they are verified and the user enabled **Allow MonyGist to crawl this site**. Configured-site pages are included in evidence and the Sources list.
- AI backend custom environment-variable names are case-sensitive and preserved as typed (valid identifiers, including lower-case and underscore-leading names). Reserved system/platform names remain blocked. Model variables accept comma-separated fallback IDs in priority order.
- Chat platform actions: confirmed GitHub Actions repository-variable writes, workflow dispatch, recent workflow-run listing; confirmed Vercel plain-variable writes and deployment listing. Tagged repair requests automatically bootstrap missing MonyGist workflow/script files without overwriting unrelated files, then dispatch a GitHub-hosted repair job. The cloud runner accepts comma-separated model fallback chains or paired provider/model fallback lists with provider-specific secrets, and performs up to two code/test/build repair iterations before the workflow commits only verified staged changes. GitHub actions require an `@` repo tag; Vercel actions use the last-selected project. Sensitive variable names are rejected.
- Complex generated project ZIP artifacts remain in local artifact storage and do not show a download button. Chat offers a GitHub commit action; the user can select an existing repository or create a new private/public repository, then commit. ZIP commit supports text and common binary assets with bounded concurrency, up to 100 files/50 MB total and 5 MB per binary file.
- Codelab editor additions: JSON formatting, comment/uncomment for supported file types, trailing whitespace cleanup. Sandbox terminal additions: `find`, `grep` (open/staged files only), `wc`, and JSON validation. Terminal remains a browser sandbox, not an OS shell.
- Previous-chat recall triggers cover explicit continuity requests and short follow-up messages; retrieval is bounded to recent chats and a small relevant set.
- Removed the App appearance page/module; automatic/system dark/light mode remains. Icons inherit theme text color and align consistently.
- Billing lists Pro benefits and Free/Pro limits more explicitly.

## Verification status
- JavaScript syntax checks passed for API routes and agent scripts.
- TypeScript/TSX transpile-only syntax checks passed for all 116 source modules.
- Direct Node assertions passed for custom case-sensitive backend variable names and comma-separated model fallback chains.
- Pure helper assertions passed for consented configured-site crawling and prompt-aware model routing.
- Chat action command parsing passed for GitHub variables, Vercel variables, workflow dispatch, workflow-run listing and Vercel deployments.
- Full TypeScript typecheck, production build, and Vitest suites were **not run** because dependency installation timed out and the project has no lockfile in this source archive. Run CI before production deployment.

## Deployment note
Run `npm install`, `npm test`, and `npm run build`. Verify GitHub OAuth/token scopes permit repository variables, workflow dispatch, creating repositories and commit operations. Confirm Vercel project access for environment variables/deployment listing. Use non-sensitive values only for chat variable writes.

---

<!-- source: MONYGIST-0.16.3-CHANGELOG.md -->
## MonyGist 0.16.3

## Paid feature: Pro Cloud Repair Agent
- Background GitHub repair jobs now require an active Premium entitlement before dispatch from chat. The backend dispatch route validates Firebase premium claims, validates repository/task inputs, rate-limits dispatches, and only then calls GitHub Actions. Free users still receive their coding response and an upgrade explanation.
- The cloud runner performs up to three repair/verification passes before failing.
- Premium feature description added to Billing.

## Notifications
- Successful commits through the shared GitHub commit helper and Codelab trigger completion notifications when notifications are enabled and the app is backgrounded.
- Chat responses continue using existing answer-completion notification flow.

## Privacy and storage
- Chat history remains stored locally in IndexedDB and is intentionally retained until the user deletes it or clears local data.
- Temporary generated artifacts older than 30 days are cleaned at app startup; a cap of 100 saved artifacts is enforced by cleanup.
- No added server-side chat-history storage.

## UX
- Capsule-shaped button treatment added consistently, with exceptions for icon-only and specialist controls.
- Payment activation gets a reduced-motion-aware celebration animation.
- Sign-in failures show a clearer next-step message.
- Keyboard/focus accessibility styles added.

## Important notification limitation
- Local GitHub commits in Codelab and shared commit flows notify when the app is backgrounded. Cloud-agent commits executed in GitHub Actions do not yet send a push callback to the user device; this needs a secure, expiring job-callback registration and is not claimed as completed.

## Verification limitations
- Syntax-transpilation checks are used because dependency installation timed out in this environment.
- Full `npm run build`, typecheck, Vitest, browser, Capacitor APK and live provider/payment integration tests remain unverified.

---

<!-- source: MONYGIST-0.16.4-CHANGELOG.md -->
## MonyGist 0.16.4 — Native build preferences and manual repair bundles

- Chat detects APK/AAB build requests and opens a native-build preference dialog when a GitHub repository is tagged.
- Cloud builds accept public repositories and private repositories accessible to the configured Forge token.
- Native capability selection (Capacitor) installs plugins, adds Android permissions, and generates a callable TypeScript helper. Native sign-in and API configuration is scanned and included in build audit artifacts.
- Build preferences include tests, lint/type checks, debug/release outputs, dependency audit, symbol/mapping collection, and use of existing signing config.
- GitHub Actions remains the build executor; the Deployments page adds a Cloud Builds tab with run status, faded live steps, and failed-job log excerpts. Failed runs can be transferred into chat for automatic AI explanation and a repair prompt.
- Generated ZIPs can be downloaded for manual upload. Automated GitHub commits are Pro-gated in the app; Free failure repair produces a ZIP bundle.
- Existing `POTHUB_` Forge environment variable names are unchanged.

## Important build setup

The backend still requires existing `POTHUB_FORGE_REPOSITORY`, `POTHUB_FORGE_BRANCH`, and `POTHUB_FORGE_GITHUB_TOKEN` settings. For private source repositories, add a worker-repository secret named `POTHUB_FORGE_GITHUB_TOKEN` with read-only Contents access to private source repositories. The workflow repository needs Actions dispatch permission. Do not store keystore credentials in chat or plain variables.

Native plugin bridge generation is currently supported for Capacitor projects. It installs the selected plugins and writes permission declarations and helper methods; app-specific screen/consent integration, Firebase push credentials, and signing configuration still require project-level setup and review.

---

<!-- source: MONYGIST-0.16.5-CHANGELOG.md -->
## PotHub 0.16.5 — navigation and Vercel PAT cleanup

- Added a dedicated Vercel Backend route in the main navigation.
- Renamed GitHub Backend navigation to GitHub Environments.
- Made the More-menu preference storage failure-safe.
- Removed Vercel OAuth UI, token refresh/revoke flow and Vercel OAuth API handler; Vercel now connects with a personal access token verified by listing projects.
- Added a dedicated Vercel Backend token verify/disconnect screen. Android stores the PAT through the existing secure-storage bridge; browser stores it in local storage.
- Added Phase 0 static audit findings and documented execution constraints.

**Validation:** raw-import check passed. Dependency installation, typecheck, build and tests could not be run because registry DNS is unavailable in the execution environment. Flutterwave V4 migration is not included because official documentation could not be fetched for verification.

---

<!-- source: MONYGIST-0.16.6-CHANGELOG.md -->
## MonyGist / PotHub 0.16.6

## Implemented in this continuation
- Added a main-navigation **Connect everything** checklist with device-local connection checks for GitHub, Vercel, AI provider keys, and verified websites.
- Added a promise-based in-app dialog provider with confirm, prompt, and alert; focus restoration, focus trapping, Escape, cancel and destructive styling. Replaced native alert/confirm/prompt calls across the source tree.
- Added a build/test guard that fails when native browser popup calls are reintroduced.
- Rebuilt GitHub Environments around repository and environment selectors, variables/secrets, filtering, masked variables, modal add/edit/rotate/delete, and bulk `.env` import. Environment secrets use libsodium sealed-box encryption to the GitHub environment public key.
- Improved Vercel Backend with modal variable creation/editing, filtering, value masking for plain values, token clipboard paste, bulk `.env` import, and in-app delete confirmation.
- Extracted and tested `.env` parsing, including malformed line reporting.
- Replaced the unlisted `tweetnacl`/`blakejs` sealed-box implementation with the project's declared `libsodium-wrappers-sumo` dependency and async sealed-box API/tests.
- Added heuristic multi-query search rewrites, result deduplication and relevance ranking.
- Added robots.txt allow/disallow parsing and sitemap URL discovery to the bounded server crawler; every page fetch continues to pass public-address and redirect validation.
- Extended isolated runner checks to include optional TypeScript typecheck and raw-import checks in addition to build/test.
- Added spacing/radius/elevation tokens, system light-mode surface tokens, and 44px navigation/action targets.
- Version bumped to 0.16.6.

## Verification caveats
- npm install timed out while resolving dependencies. There is no installed `node_modules`, so Vite build, project typecheck and Vitest are blocked.
- TypeScript parser checks passed for all `src`, `server/src` and `sandbox/runner/src` TypeScript/TSX files.
- Native-dialog guard passed.
- Flutterwave V4 migration was not implemented because the environment had no accessible official documentation/web retrieval. The existing V3 integration is still present and must not be described as V4.
- OAuth, Firebase, Vercel, GitHub APIs, sandbox Docker isolation/streaming, Android runtime and production deployment were not live-verified.

---

<!-- source: MONYGIST-0.16.7-CHANGELOG.md -->
## PotHub / MonyGist 0.16.7

## Added
- Vercel deployment verification for committed Pro repairs: deployment matching the commit SHA is watched for READY/ERROR/CANCELED.
- Automatic rollback commit attempt after a matching Vercel deployment fails or is canceled, using saved pre-fix file contents.
- Safe timeout/no-match behavior: never rollback based on an unrelated or unknown deployment.
- Crawler transient retry (one retry on fetch exceptions, HTTP 429 and 5xx) and a four-fetch concurrency cap.
- Unit test for rollback patch generation and crawler transient retry.

## Not complete / blockers
- Flutterwave V4 not migrated: official docs were not reachable because DNS resolution failed. Existing Flutterwave V3 remains.
- Autonomous agent still lacks file/search/patch/command/test/git-diff tool execution loop and configurable step budget.
- Sandbox persistent multi-step shell session and live stdout/stderr streaming remain unimplemented.
- Crawl JS-rendered fallback, PDF text extraction and advanced paywall/blocked/freshness handling remain unimplemented.
- npm install timed out due network; full Vite build/typecheck/Vitest cannot be certified.

## Verification
- Search and crawl tests run via Node 22 type-stripping: 15/15 passed.
- Native dialog guard: PASS.
- Raw-import guard: PASS.
- TS/TSX/JS syntax transpilation with global TypeScript: 163 files, 0 syntax diagnostics.
- Full typecheck: BLOCKED (`vite/client` types missing).
- Full Vitest: BLOCKED (`vitest` missing).

---

<!-- source: MONYGIST-0.16.8-CHANGELOG.md -->
## MonyGist 0.16.8

- Fix deployment freshness detection: every build now has a unique deployment ID, including rebuilds of the same commit and deployments without Git metadata.
- Improve update checking: check on app startup and visibility, poll every 2 minutes, and provide a manual update check in About.
- Centralize web service-worker registration and remove duplicate registration from platform initialization.
- Restrict web service-worker registration to production web deployments.
- Refresh PWA app icons to a monochrome black/white design matching the app's dark monochrome palette.
- Bump app version to 0.16.8.

---

<!-- source: MONYGIST-0.16.9-CHANGELOG.md -->
## MonyGist 0.16.9

## Persistent isolated sandbox
- API gateway endpoints: `/api/sandbox/create`, `/api/sandbox/exec`, `/api/sandbox/close`.
- Runner sessions use per-user ownership checks, expiry cleanup, 1 GB memory / 1 CPU / 192 PID limits, no network, read-only root with bounded workspace mount, and 90-second shell-command cap.
- Codelab adds remote session control and remote test/build shortcuts. Commands are prefixed `remote`, for example `remote npm test`, `remote npm run build`, `remote flutter analyze`.
- Runner deployment is still an external service and must be configured; the UI reports unavailable when it is not.

Flutterwave intentionally left untouched.

## Tool-using Engineering Agent
- ZIP-attached coding requests now enter a bounded 12-step file-tool loop with list/read/search/write and isolated run commands, followed by review and project validation.
- The agent does not use network tools from the sandbox, blocks common network-shell commands, and reports command status rather than inventing checks.

## JS crawler fallback
- Optional server-side Browserless-compatible rendering fallback is available when normal fetch fails or produces short HTML. Configure `CRAWL_BROWSERLESS_URL` and `CRAWL_BROWSERLESS_TOKEN`. Keep browser service network-isolated from private/internal networks.
- `delete_file` tool and `=== DELETE: path ===` markers are supported; reviewed merged ZIPs apply deletions, patch-only archives include a deletion manifest.

---

<!-- source: MONYGIST-0.16.10-CHANGELOG.md -->
## MonyGist 0.16.10

- Wired a Cloud Agent configuration panel into the GitHub repository deployment view.
- Configures provider/model GitHub Actions variables and an encrypted `MONYGIST_API_KEY` secret through GitHub APIs.
- Cloud-agent dispatch now checks repo configuration before queuing and provides an actionable setup message.
- Added MonyGist-specific workflow run list, status polling, run details, job steps, logs, cancel and retry controls.
- GitHub job log downloads are decoded from the returned ZIP archive instead of displaying binary ZIP data.
- Repair patch/summary artifacts are uploaded for 14 days.
- Agent job detail/log refresh now polls while active.
- Cloud agent workflow now uses `npm ci` when a lockfile is present, falls back to `npm install` when no lockfile exists, and runs tests/build in CI mode.
- Agent patch bundles now support safe file deletion as well as creation/updates; dependency installation follows npm/pnpm/yarn lockfiles.
- Added project-aware verification for Node, Python, Flutter, Go, Rust, Gradle, Maven and PHP, with corresponding GitHub Actions toolchain setup.
- Flutterwave remains unchanged.

---

<!-- source: MONYGIST-0.16.11-CHANGELOG.md -->
## MonyGist 0.16.11

Environment editing

- Vercel Backend: fixed the TS2339 build error (`value` missing from `VcEnvVariable`). Plain variables now load their values, so they can be viewed and edited in place.
- Vercel Backend: editing targets, comment or type no longer forces a new value; leaving the value blank keeps the current one (the PATCH omits `value`).
- Vercel Backend: secrets are now created as `sensitive` (the legacy `secret` type needs a pre-made Vercel secret and failed). Sensitive variables skip the Development target, which Vercel does not allow.
- Vercel Backend: .env import keeps the dialog open when some entries fail; errors now show inside dialogs, not behind them.
- GitHub Environments: New environment and Delete environment actions, so a repo with no environments is no longer a dead end; names are locked while editing; stale rows are cleared when a repo has no environments.
- Tests added for plain-value listing and value-less updates.

---

<!-- source: MONYGIST-0.16.12-CHANGELOG.md -->
## MonyGist 0.16.12

Fixes the Vercel build failures (tsc --noEmit) reported on commit 4d553f0.

- Icon: added the missing `plug` icon used by the Connect everything menu item (TS2322).
- Codelab: restored the missing `remoteSession` / `remoteBusy` state used by the persistent sandbox controls, typed the `setup` field returned by /api/sandbox/create, removed the unused `idToken` import (TS2304, TS2339, TS6133).
- toolAgent: removed the unused `ProviderErr` import (TS6133).
- Storage: imported `useDialog` (TS2552).
- Dialog: the React `KeyboardEvent` type shadowed the DOM `KeyboardEvent` in the document key listener; the React one is now imported as `ReactKeyboardEvent` (TS2769).

---

<!-- source: MONYGIST-0.16.13-CHANGELOG.md -->
## MonyGist 0.16.13

- Fixed the Vite build error `Could not resolve "./libsodium-sumo.mjs"` from libsodium-wrappers-sumo: added libsodium-sumo as a direct dependency and aliased the wrapper's relative import to the real file in vite.config.ts.

---

<!-- source: MONYGIST-0.16.14-CHANGELOG.md -->
## MonyGist 0.16.14

- Fixed the Vite build error "Top-level await is not available" from libsodium-wrappers-sumo: the build now uses the package's CommonJS entry instead of its Node-oriented ESM files.

---

<!-- source: MONYGIST-0.16.15-CHANGELOG.md -->
## MonyGist 0.16.15

- Vercel Backend: fixed "You cannot change the key of a Sensitive Environment Variable" when editing/rotating. Updates no longer send the key, and the name field is locked while editing. To rename a variable, create the new one and delete the old one.

---

<!-- source: MONYGIST-0.16.16-CHANGELOG.md -->
## MonyGist 0.16.16

- Replaced every remaining native browser `<select>` (Vercel value type, GitHub repository and environment, Cloud Agent provider) with the app's own Select menu; Select gained a `disabled` prop.
- Vercel Backend: new Redeploy button (api/vercel/redeploy) that rebuilds the latest ready production deployment so changed variables take effect.
- Vercel Backend: stale errors are cleared when opening Add/Import; adding a variable whose name already exists now updates it instead of failing.

---

<!-- source: MONYGIST-0.16.17-CHANGELOG.md -->
## MonyGist 0.16.17

Chat
- Removed the "Tag a GitHub repo with @ …" note above the composer.
- Tagged repositories are now read completely: every readable text file is included in full (no 40-file, 80 KB-per-file or 150 KB caps), read from Git blobs so files over 1 MB work, with the full file list. Huge repos are split across several attachments; anything not read is named under NOT INCLUDED.
- Attachments accept any file or media (photos, video, audio, archives, binaries). Per-message limit raised to 40 files. Media is passed to models that read it natively.

Codelab
- Fits the phone viewport (nothing overflows sideways except the toolbar); uses the full width on desktop.
- Upload (any file type, or ZIP) just updates the file tree: rows get fresh "just now" timestamps, folders inherit the newest child time, and Commit becomes active. The per-file staged list is gone.
- Removed the "Update files with Codelab" commit bar; the commit message is generated from the changes. The bar now shows the change count, Unstage all and Commit.
- Success/failure popups for every Codelab action.
- New toolbar tools: Refresh, Expand all, Collapse all, Branches, Pull request, Audit, Sandbox, Copy files, GitHub, Vercel, Unstage all; in the editor: Unstage file, Go to line, Copy path, Save file.

---

<!-- source: MONYGIST-0.16.18-CHANGELOG.md -->
## MonyGist 0.16.18

- GitHub deployment: removed the "GitHub Actions environment" variables/secrets cards (managed in the GitHub Environments page). The Cloud Agent setup stays.
- Analyze popup now fits phone screens: no horizontal overflow; timeline, logs and code wrap inside the viewport.
- Faster code reading: files are read by Git blob id with a session cache (repeat reads are instant), 12-16 reads in parallel (was 4-8), and large repos are read 4 parts at a time (was 2).

---

<!-- source: MONYGIST-0.16.25-CHANGELOG.md -->
## MonyGist 0.16.25 — resumable repository reading

- Tagged repositories are planned from GitHub's file tree without fetching every file body.
- The first request reads one bounded chunk (24k characters target; a file segment is capped at 18k) and prioritized issue-related/config/orientation files.
- Large repositories are explicitly identified in the assistant's response and user is asked to Continue.
- Continue loads the per-chat IndexedDB state, prior compact findings, repository revision/ref manifest, file cursors and unread path candidates, then reads the next chunk.
- The assistant's prior findings can prioritize unread files; repository reading notes persist compactly across long conversations.
- The final chunk instructs the model to produce a consolidated report with evidence, confirmed causes vs hypotheses, and solution.
- Failed requests restore the reading cursor to retry the same chunk.
- Imported build-log context uses this reader; the dedicated Analyze/Fix workflow also uses conservative sequential 14k chunks.

Validation: changed TypeScript/TSX files passed TypeScript transpile syntax diagnostics. Full typecheck/build/test are unavailable because dependencies are not installed (`vite/client` is missing).
- Long model outputs still use the existing automatic continuation driver so final reports are delivered in complete Markdown/code sections when providers stop at output-length limits.
- Validation also includes a mocked runtime exercise: large file splitting into six chunks and cursor rollback both passed.

---

<!-- source: MONYGIST-0.16.29-CHANGELOG.md -->
## MonyGist 0.16.29

- File-allowance check no longer blocks a send when the quota service is unconfigured/unreachable (e.g. VITE_API_URL points at the website). Real quota-reached, sign-in and server errors still block. Trade-off: while the service is misconfigured, free-tier limits are not enforced.
- Repository reading chunks raised from 12k to 20k characters (per-file piece 10k to 15k) to cut the number of requests and provider rate-limit hits.
- Chat: "Fix these issues" button after a completed repository analysis (uses the saved findings; Pro cloud repair still queues as before).
- Final analysis now ends with an "Analysis complete" explanation: what failed, why, what to change per file.

Checks: TypeScript syntax transpile of Home.tsx and context.ts passes. Full typecheck/build not run (dependencies not installed).

## Flutterwave v4 — not migrated (see BILLING-V4-FINDINGS.md)

## MonyGist 0.16.30
- Fix button: when the model's JSON file list is missing/cut off, affected files are now read from the "## Affected files" section of the analysis (only paths that exist in the repo tree), so Fix appears without another AI request.
- Local-first reading: a failing test file now also pulls in the source file it tests (and vice versa) before anything is sent to AI.
- Repair panel sized to the visible screen (100dvh) so its footer/Fix button is not pushed off-screen on phones.

## MonyGist 0.16.30 — Codelab / deployment review
- Codelab commit: branch names containing "/" (feature/x, dependabot/…) were URL-encoded as %2F in git ref requests, which GitHub's git-ref endpoints can reject (commit failed on those branches). Now encoded per segment, like the rest of the app.
- Codelab commit: every edited file was written as mode 100644, silently dropping the executable bit on scripts (gradlew, deploy.sh, git hooks), which breaks CI/deploy steps. The existing file mode is now preserved.
- vercel.json: the SPA rewrite no longer catches /assets/*. A missing hashed asset (common right after a deploy, from an old cached page) previously returned index.html with a 1-year "immutable" cache header; it now returns a real 404.
- Checked, no change: build pre-checks (native-dialog guard, ?raw imports) pass; all 152 TS/TSX files parse; all api/scripts JS files pass node --check; the cloud-agent and Codelab-command workflows do not overwrite foreign workflow files.
- Not verified (no dependencies here): full `tsc --noEmit`, vitest. CI's "Web app tests and build" failure (research.test.ts / deliver.ts assertions) is still open.

---

<!-- source: MONYGIST-0.16.32-DEEP-AUDIT.md -->
## MonyGist 0.16.32 — Deep audit and fixes

## Fixed in this pass

- Removed the remaining deployment-failure auto-commit/rollback implementation from the AI repair flow. Repair generation now produces a reviewable ZIP and never writes to GitHub. Codelab's explicit, user-triggered commit workflow remains.
- Removed stale “continue in chat” / “repair in chat” transfer paths. Forge failures now open the retained AI log analysis and manual repair bundle flow.
- AI repair refreshes the repository tree and current file contents before creating a bundle. A newly existing create target becomes an edit; missing or unreadable affected files stop preparation rather than silently applying stale context.
- Added strict repair bundle path validation and a manual README for changes/deletions.
- Hardened Forge workflow input handling by moving shell-interpolated inputs to environment variables and validating repository/project/output values.
- Expanded build-log secret redaction (quoted and unquoted env/JSON values, database URLs, credentials, tokens, private-key blocks, bearer values and GitHub tokens).
- Added compressed-log ZIP central-directory preflight limits to prevent unsafe decompression of oversized log archives.
- Forge build details now refresh their selected job timeline/logs during active runs and show artifact name, size and expiration. Artifact download remains through the GitHub Actions run page.
- Capacitor setup now scaffolds missing `@capacitor/android`, CLI and configuration, creates an Android platform if absent, aligns plugin versions to the detected Capacitor major, and packages generated source/config/Android files as a separate integration artifact. Signing and local/environment files are excluded from that source bundle.
- Fixed local-notification scheduling helper to use the plugin's `schedule.at` structure.
- Native project detection/audit no longer treats every Android directory as Capacitor; pure native Android projects receive audit output without Capacitor plugin injection.
- Added Flutter web build output support, deterministic checks for unsupported web engines, and required build-script/React Native web checks.
- Premium verification failures now show a retry/error state rather than incorrectly presenting a paywall.
- App Builder drafts are stored in IndexedDB and migrate old non-secret localStorage drafts. Clearing a draft no longer re-saves it.
- IndexedDB UUID fallback, blocked-upgrade error, and duplicate-project media ID remapping are safer.
- Login/session error storage is guarded when browser storage is unavailable. Login visual/form flow was not redesigned.
- Deployment tab/repository preference storage is guarded.
- Added local Codelab utilities and search: JSON, Base64, URL, JWT decode, SHA-256, UUID, regex, Android signing setup, HTML escape, timestamp, environment redactor, CSS minifier, color conversion.
- Added a workspace-wide local search (`Ctrl/⌘K`) for pages/features; it is local-only and makes no server/API call.
- Reworked dashboard cards and responsive layout; retained separate AI Providers, Billing, Configured Websites, Codelab, Deployments, GitHub Environment and Vercel Backend pages.

## Validation run

- Native browser-dialog guard: PASS
- Raw import-target checker: PASS
- Existing MonyGist agent workflow tests: 5/5 PASS
- Workflow YAML parse: PASS
- Bash syntax for all 14 workflow `run` blocks: PASS
- TypeScript/JavaScript syntax transpile scan: 159 files, 0 syntax errors; static custom-icon map audit: PASS
- Codelab utility manual checks: PASS (14 checks)
- Forge log redaction and ZIP preflight manual checks: PASS
- Capacitor scaffold/plugin/permission fixture checks: PASS
- Pure Android non-Capacitor fixture: no Capacitor plugin injection

## Not verified

- Full `npm install`, production Vite build, strict TypeScript typecheck, Vitest suite and Android build could not run in this environment. Dependency installation timed out; offline install reported `ENOTCACHED` for `@aparajita/capacitor-biometric-auth`. `tsc --noEmit` is blocked by missing `vite/client` type dependencies. Syntax checks do not replace a full type/build check.
- Browser and standalone Capacitor visual/device testing was not run.
- Existing authentication, billing, AI-provider, configured-site, GitHub Environment and Vercel Backend flows were preserved, but full integration tests could not be run without dependencies/configuration.

## Still incomplete from the requested full overhaul

- Bubblewrap/TWA engine, website/PWA URL-only builds, and Capacitor URL-only website wrappers are not implemented yet. Current App Builder requires a GitHub repository and supports repository-based Auto, Capacitor standalone, React Native, Native Android and Flutter builds.
- A real browser-side/remote keystore file generator is not implemented. Codelab's Android signing helper creates a password and keytool instructions only; it does not create JKS/PKCS12 files.
- Deep-link/app-link configuration, URL routing, and app-specific runtime permission/consent UI are not automatically wired into the app. Capacitor build integration adds selected plugins/manifest permissions and a helper bridge/source artifact; project code still must call the bridge and provide consent UX.
- Native compatibility/auth checks remain heuristic and do not replace real-device tests. The build log and artifact UI is implemented, but artifact download is through GitHub Actions rather than streamed directly through MonyGist.
- Full production type/build/test verification remains outstanding due unavailable dependencies.

---

<!-- source: MONYGIST-0.16.33-ANDROID-BUILDER.md -->
## MonyGist 0.16.33 — Android Builder expansion

## Implemented in this pass
- Forge supports HTTPS URL-only source inputs for `capacitor-url` and `twa` (repository builds remain supported).
- Capacitor URL wrapper source generator produces a remote-site wrapper and Capacitor config; cloud workflow scaffolds Android, installs Capacitor dependencies, syncs, and builds APK/AAB.
- Bubblewrap CLI TWA workflow path is added. TWA init/build is experimental: Bubblewrap may need site-specific manifest, icon, package ID, signing, or Digital Asset Links configuration; failure is surfaced in the GitHub Actions log instead of pretending to be a successful APK.
- Native feature scaffolding adds compatible Capacitor dependencies, Android permissions, generated callable bridge functions, and a placeholder consent gate (`window.confirm`). Replace this placeholder with accessible product-specific permission/consent UX before release.
- URL wrapper builds add HTTPS `autoVerify` App Links intent filter for the wrapper host. The worker writes a report with the required `/.well-known/assetlinks.json` publication step; it does not control or publish the user's website.
- CodeLab Android signing utility now generates a downloadable local shell script that creates a real JKS keystore with `keytool`, refuses overwrites, prints the certificate fingerprint, and emits a base64 CI secret locally. It never uploads the key. Treat the base64 output and key file as secrets.
- Chat build dialog supports URL-wrapper/TWA engine selection and source URL.
- HTTPS URL validation rejects localhost and non-global/private IP targets in API validation and workflow input validation.

## Limitations / not falsely represented as complete
- TWA/Bubblewrap is experimental and can fail on sites without a valid manifest, supported icons, package metadata, and Digital Asset Links; its noninteractive CLI initialization behavior is not guaranteed for all Bubblewrap versions.
- URL wrappers are remote-site shells (not an offline website snapshot). They depend on internet availability and the site allowing embedding/remote navigation in the Android WebView environment.
- App Links need `assetlinks.json` with the final package ID and signing-certificate fingerprint published by the website owner. This worker cannot publish it.
- The generated consent gate is a simple confirmation placeholder. It is not a complete privacy, accessibility, or runtime permission workflow.
- Native plugin selection and Android scaffold are still subject to upstream Capacitor/plugin compatibility. Device testing is required.
- Release APK/AAB signing is not automatically configured in the cloud. The local keystore generator is available; configure signing in a secure CI environment separately.
- Full typecheck, Vite build, Android builds and device tests remain unavailable in this environment because dependencies are not installed. See verification results below.

## Verification
- `node --check` for the changed API and generator scripts: passed.
- Workflow YAML parse plus `bash -n` for every workflow run block: passed.
- TypeScript parser scan of 361 TS/TSX/JS/JSX source files: 0 syntax diagnostics.
- Native dialog guard and raw import guard: passed.
- Agent workflow test suite: 5/5 passed.
- New Forge Android feature tests: 3/3 passed (URL safety, URL wrapper generation, App Links wiring and native capability bridge fixture).
- Direct HTTPS validation checks (public HTTPS accepted; HTTP, credentials, loopback/private IPv4 and IPv6 rejected): passed.
- `tsc --noEmit` could not proceed because `vite/client` type definitions are not installed. No full production build or actual cloud/device build was run.

## App Links for source Capacitor repositories
- Forge has an optional HTTPS App Links domain input for explicit Capacitor builds.
- Android manifest `autoVerify` intent filter is added.
- `@capacitor/app` is added and a generated App Links listener helper is written.
- Forge automatically injects the helper call into a detected conventional entry file (`src/main.tsx`, `src/main.ts`, `src/index.*`, or `main.*`) if it is not already wired. If no entry is found, it reports that manual import is needed.
- The listener routes launch and `appUrlOpen` URLs only for the configured host.
- Publishing `assetlinks.json` and testing the final signed app remain manual/domain-owner steps.

---

<!-- source: MONYGIST-0.16.34-CHANGELOG.md -->
## MonyGist 0.16.34

- Add 50 local-first Developer Tools and configured-provider AI helpers with IndexedDB history, privacy redaction, safe HTML preview, and timed regex worker.
- Improve local tool correctness: strict UTF-8 Base64 decode, CSV header validation, shell-safe API request command generation, CSS minifier string preservation, RGB/gradient validation, and timestamp seconds/milliseconds handling.
- Add Android signing PEM helper clarifications and non-CA self-signed certificate usage constraints; it still does not directly export a JKS/PKCS12 keystore.
- Expand workspace search across pages, section keywords, and individual developer tools.
- Add Codelab Termux-style Ubuntu CLI preset, Android SDK provisioning, Flutter/Full toolchain presets, and remote-runner safety/cost notice.
- Fix ForgeBuild free quota type and show successful vs pending/running reserved builds correctly; refresh quota after failed dispatch.
- Fix the Codelab Git tree `mode` type and keep root/nested project copies synchronized.
- Keep Vercel install/build settings with dev dependencies and build through `npm run build`.

---

<!-- source: MONYGIST-0.16.35-CHANGELOG.md -->
## MonyGist 0.16.35

- Removed the static public-information splash page from the HTML root. The React app now owns the root view immediately.
- Fixed Developer Tools route parsing: internal hash routes were stored without `#` but matched against patterns including `#`, so tool detail and history screens never resolved.
- Added a featured, direct-opening Android Keystore Generator card.
- Renamed the existing Android signing-material helper to make it searchable and discoverable. It generates PEM key/certificate material locally and provides PKCS12/JKS conversion commands; it does not create binary keystore files itself.
- Sensitive signing material remains excluded from IndexedDB history.

---

<!-- source: MONYGIST-0.16.36-CHANGELOG.md -->
## 0.16.36

- Mobile-first responsive shell and safe-area support.
- Responsive desktop persistent sidebar, larger content workspace and wider editor layouts.
- Mobile/tablet overflow, form sizing, dialog actions, touch target and typography improvements.

---

<!-- source: MONYGIST-0.16.36-RESPONSIVE.md -->
## MonyGist 0.16.36 — Mobile-first responsive layout

- Reworked shell layout defaults to mobile-first: compact top bar, drawer navigation, safe-area-aware padding, viewport-height sizing and scroll containment.
- Desktop (900px+) uses persistent sidebar navigation, wider work area and expanded repository/editor layout.
- Prevented common horizontal overflow from code, forms, cards and wide data tables; tables scroll inside local containers.
- Mobile adjustments: touch-sized controls, 16px form text to avoid Android/iOS zoom, adaptive headings/cards, full-width dialog actions and stacked repository/editor layouts.
- Added tablet/desktop responsive transitions and large desktop content widths.

Version 0.16.36. CSS/layout-only change plus package version bump. Full app production build is not verified in this environment.

---

<!-- source: MONYGIST-0.16.37-CHANGELOG.md -->
## MonyGist 0.16.37

- Codelab commits upload staged files in batches of up to 20 (instead of 4), with progress messaging.
- Developer Tools results now have format selection and download support for TXT, JSON, CSV, HTML, XML, Markdown, YAML and hex. These are exports/wrappers of the actual result, not a claim that each tool natively produces every format.
- Android Keystore Generator provides direct downloads of the generated PKCS#8 private-key PEM and self-signed certificate PEM separately. These are real cryptographic artifacts generated in-browser.
- The generator still does not directly produce a binary JKS or PKCS12 keystore; use its OpenSSL/keytool conversion commands to create those formats.

---

<!-- source: MONYGIST-0.16.39-ANDROID-STUDIO.md -->
## MonyGist 0.16.39 — Android Build Studio UX

- Rebuilt App Builder navigation into Repositories, Studio and Build History.
- Reuses the GitHub credential connected in Codelab; no connect flow inside App Builder.
- Repository catalog limited by existing repository access policy, searchable, and opens inspection.
- Website URL inspection path added.
- PWA/manifest detection indicators, app identity, icon preview/upload, concise feature explanations, integration preview, links, appearance, output, workflow and quality cards.
- Mobile-first responsive cards and controls.
- Added AAB-only output value to API/workflow input validation; AAB-only validation and task guards are implemented in the worker; workflow execution still requires external verification.

## Verification caveats

The source was edited and duplicated root/nested app files synchronized. Full dependency-enabled build and workflow execution are not verified in this environment. The existing Forge server-dispatch architecture remains in place in this patch; this UX update does not yet migrate the worker into each user's repository or eliminate the central Forge configuration requirement.

---

<!-- source: MONYGIST-0.16.40-APP-BUILDER-AND-TOOLS-FIX.md -->
## 0.16.40 — App Builder silent failure + Developer Tools fixes

## App Builder ("Create APK/AAB does nothing")
Root cause: `ForgeBuild.tsx` kept the error state as `const [,setError]=...`, so every validation or server error was thrown away and the button appeared dead.
- Errors now render in a visible "Build not started" banner above the button (and scroll into view).
- Website-only builds sent `projectType: capacitor` with no repository; the server rejects that (needs `capacitor-url`). Now mapped correctly.
- TWA needs a website URL; a Website address field now appears and is validated (repo + TWA previously sent no URL).
- AAB without "Release build" and APK without Release/Debug were rejected by the server; the checks are now made consistent client-side.
- "Allowed hosts" accepted a bare host or a comma list but the server wants one https URL; first host is normalized to https://host, and it is not sent for TWA (server returns 400 for that).
- Package-name suggestions are always valid (no `..`, segments never start with a digit); clear message with a suggestion if invalid.
- Request timeout raised 15s -> 60s (the server makes 3 sequential GitHub calls).
- Sign-in failures get an explicit "sign in" message.
- Build History now lists real runs from `/api/forge/runs` (auto-refresh while any run is queued/running).
- Build button label follows the chosen output (APK / AAB / APK & AAB).
- Honest note added: app name, package, version, icon, splash, orientation are only stored in the request summary; the GitHub worker does not apply them yet.

## Codelab developer toolbox (`src/codelab/`)
- CSS minifier corrupted CSS: `.card *` -> `.card*`, `:not(.a) .b` -> `:not(.a).b`, `a[href] span` -> `a[href]span`, `and (` -> `and(` in @media. Rewritten conservatively.
- Env redactor leaked every line after the first of a multi-line quoted secret (PEM keys) and missed bare `*_KEY` variables.
- Base64 decode now accepts URL-safe / unpadded input; clearer errors for JSON, URL, JWT, Base64.
- Color converter: added hsl()/hsla(), rgba(), 3/4/6/8-digit hex with alpha.
- Regex tester: accepts `/pattern/flags`, rejects empty pattern, caps output at 500 matches.
- Keystore script: `base64 -w0` is GNU-only (failed on macOS); replaced with a portable pipeline. Verified end-to-end with keytool.
- "Download script" and "Export workspace ZIP" used blob-URL anchors (do nothing in the Android WebView, and ZIP revoked the URL immediately); both now use `platform.saveFile`.
- Source audit: `insecure-http` rule fired on every https:// URL, localhost and XML namespaces; `innerHTML ==` was flagged as injection. Fixed.

## Developer Tools page
- `env-redact` leaked multi-line secrets and missed `export KEY=...` and `x-api-key:` forms.
- `query-parse` dropped repeated keys (`a=1&a=3` -> only 3); now returns arrays.
- AES decrypt gives a clear wrong-passphrase message; incomplete envelope message.
- Base64 decoder accepts URL-safe input; OpenAPI checker explains YAML is unsupported.
- Downloads (result, private key PEM, certificate PEM) go through `platform.saveFile`.

## Tests
- Added tests for the minifier, redactor, base64, colors, regex tester and audit rules.
- `scripts/monygist-agent.test.mjs`: updated a stale assertion (dispatch now also sends `engine_preset`).

## Not verified here
No network: dependencies could not be installed, so `npm run build` and vitest were not run. Changed logic was executed directly with tsx and a vitest shim (22 tests passing); TypeScript was checked with the compiler minus missing-package noise (no syntax, unused-variable or undefined-name errors). Redeploy to confirm.

## App Builder no longer needs any server "Forge" settings
Builds now run inside the user's own GitHub repository with the GitHub account already connected in Codelab:
- New `src/repo/androidBuild.ts` + `.github/workflows/monygist-android-build.yml`. Pressing Build commits that workflow to the repo (default branch and the chosen branch), starts it with `workflow_dispatch`, follows the run, and downloads the APK/AAB (unzipped, saved through the platform save/share layer).
- Supported: Capacitor / web apps with a build script (Capacitor is added automatically), React Native, Flutter, native Gradle projects. Java 17 or 21 is picked from the Capacitor version.
- Signing: a temporary key is generated so release APKs install for testing; add repo secrets ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD to sign with your own key (needed for Google Play AAB).
- Version name/code are applied to any project; app name/package only when MonyGist has to create the Android project. Blank fields keep the project's own values.
- GitHub OAuth now requests `repo workflow` (writing workflow files needs `workflow`). Existing connections must disconnect and reconnect once in Codelab; the Studio detects this and says so.
- Removed from App Builder: free-build quota card, /api/forge and /api/forge/runs calls, website-wrapper/TWA mode, and the icon/splash/orientation/link/native-feature cards (they were never applied to the build).
- Deployments > Cloud builds now points to App Builder; the server-bound `ForgeBuildRuns` component was deleted. `api/forge*.js` and the pothub-forge worker workflow are no longer called and can be removed.

Verified locally: workflow YAML parses; every `run:` step passes `bash -n`; project detection, version edits and package-id generation were run against sample layouts. NOT verified: an actual GitHub Actions run (no network here).

---

<!-- source: MONYGIST-0.16.45-UPGRADE-NOTES.md -->
## MonyGist 0.16.45 — GitHub permission and commit reliability pass

## Changes
- GitHub OAuth now requests `repo`, `workflow`, and `delete_repo`, matching the Codelab features currently exposed. `delete_repo` is powerful: it permits permanent repository deletion, which remains behind Codelab's two-step destructive confirmation.
- Codelab's connection screen now explains why each scope is requested and documents the narrower fine-grained PAT alternative, including organization SSO/approval caveats.
- Codelab 404 diagnostics distinguish missing/inaccessible branches, contents paths, Git data operations and private resources hidden by GitHub.
- Shared `commitFiles()` now checks repository identity and push access before creating Git objects, aligning it with Codelab's own commit preflight.
- Package version advanced to 0.16.45.

## Automation recommendation for the next feature
**PR Guardian — automatic pull-request review and CI failure triage.** When a pull request is opened/updated, MonyGist can use the repository owner's configured BYOK provider to review the diff, identify concrete defects/security risks, and post a concise review summary. When CI fails, it can collect the failed job logs and produce a diagnosis. A separate opt-in repair action can create a fix branch and pull request after tests pass. It must never push directly to a protected/default branch or execute untrusted PR code with secrets.

This automation is specified as the recommended next implementation, not claimed as implemented in this release. It needs a dedicated workflow, bounded log/diff handling, fork-PR secret isolation, provider adapter tests, duplicate-comment suppression and a UI setup/enable/disable control.

## Verification status
- `node --check` passed for the GitHub OAuth route and existing cloud-agent script.
- Full TypeScript/Vite build and Vitest suite were **not run**: dependencies are absent and `npm install --ignore-scripts --no-audit --no-fund --prefer-offline` timed out in this environment.
- Live OAuth consent, organization SSO, repository deletion, commits, and Actions dispatch require testing against a real GitHub account/repository.

---

<!-- source: MONYGIST-UPGRADE-NOTES.md -->
## MonyGist upgrade notes

## Included in this source update

- Rebranded the visible app title, metadata, route labels, help copy and docs from Pothub to MonyGist. Legacy app identifiers, storage keys, API routes, OAuth IDs and the existing hosted URL are intentionally retained to avoid breaking installed clients, sign-in and saved data.
- Replaced the PWA icon set with the new MonyGist developer mark and updated the Android notification vector artwork while retaining its resource identifier.
- Restored/kept the AI Providers interface: provider connections, API-key/model setup, backend connection, and provider-specific allowed-email environment-variable names are present in `src/pages/Providers.tsx`.
- `@` repository tags are persistent in the composer. Users can toggle tags off or replace them; the selected tag is saved locally. The picker no longer offers a one-message-only tag mode.
- Repository chat context now includes the complete GitHub file listing plus up to 40 prioritized files, with an aggregate cap of 150k characters per tagged repository and an 80k per-file cap. Orientation files are included if the prompt doesn't identify code paths. Ignored/binary/oversized paths remain filtered.
- GitHub CI runs on pushes to all branches (as well as pull requests and manual dispatch) and executes the existing app tests/build, API tests/typecheck and sandbox-runner tests/typecheck on GitHub-hosted runners. Tagged cloud repairs auto-install the MonyGist workflow/script if absent, dispatch on GitHub Actions, use ordered model/provider fallbacks and retry once after test/build failures before a final verification step.

## Additional 0.16.2 wiring

- Auto-routing now prefers quality-ranked models for coding, production, security, debugging, verification, and research tasks; quick/simple prompts prefer faster models. A last-known-good model is retained for speed-oriented routes, while quality routes start from the ranked quality candidate. Explicit model preferences still take precedence. Provider/model fallback remains active.
- Research crawls up to two verified configured sites per request only when the user has enabled the crawl consent. The configured site pages are added to the evidence/source set, and citations link directly to the pages. Consent is read from the existing configured-site local setting.
- The AI backend accepts valid case-sensitive custom environment-variable names as entered (including lowercase and underscore-leading names), while rejecting reserved platform/system names. Model variables accept ordered comma-separated model IDs and the backend falls back across those models.
- Project ZIP artifacts are retained in local artifact storage and are not offered as a download button in chat. A GitHub commit action can commit the ZIP contents, including supported binary assets, into an existing repository or create a new private/public repository first. GitHub commit upload uses bounded parallel blob creation and size/file-count limits.
- Codelab editor tools include JSON formatting, comment/uncomment for supported file types, whitespace cleanup, and terminal commands `find`, `grep` (open/staged files only), `wc`, and JSON validation. The sandbox remains a browser sandbox, not an OS shell.
- The App appearance page was removed from navigation and the page module removed; automatic/system dark/light theme remains. Icons inherit text color and align consistently across themes.
- Chat platform actions now include confirmed non-sensitive GitHub variable writes, workflow dispatch, workflow-run status, Vercel plain-variable writes, and deployment listing. Tagged coding/repair requests auto-install missing MonyGist workflow/runner files without overwriting unrelated files, then dispatch the GitHub-hosted job. GitHub actions require an `@` repository tag; Vercel actions use the saved selected project. Sensitive variable names are rejected.
- Pro features/limits are documented in Billing: five configured websites, unlimited daily analysis/background-analysis quota, full GitHub repo listing, while the 20-file per-message cap and Free core features remain.

## Not completed in this update

- Full Claude-class coding behavior is not a model-level guarantee. The app currently relies on the configured AI providers; coding quality is improved by explicit repository-agent instructions and richer context, but no new proprietary reasoning model is bundled.
- Repository context is still bounded and prioritized, not a complete copy of every file in arbitrarily large repositories. An agent-driven follow-up fetch tool or cloud runner is needed to fetch additional exact files on demand.
- Repair/fix actions are not yet converted into a GitHub Actions dispatch workflow. Existing Analyze/Fix and repository write flows remain in the app/backend architecture; this CI workflow verifies commits remotely but does not itself perform the agent's repair. A full GitHub-hosted repair runner requires a workflow template in each target repository or a centrally hosted runner with scoped credentials, secure provider-key handling, job status/result transport, approvals for writes, and a dispatcher integrated into chat.
- Natural-language GitHub Actions/Vercel variable writes from chat, including confirmation-first agent actions, are still not fully wired in this update. This requires dedicated permission-checked API methods, variable classification/validation, explicit confirmation before writes, and UI/job results. Do not send secrets through plain variables.

## Verification

The project build/test commands are configured in GitHub CI. Local dependency installation timed out, so the production build and full Vitest suites could not be executed. TypeScript transpile-only syntax diagnostics passed for all edited TS/TSX modules. API gateway custom-variable and comma-separated model-fallback behavior was exercised with direct Node assertions. A full CI run is still required before production deployment.

---

<!-- source: NATIVE-GITHUB-OAUTH-0.16.21.md -->
## Native GitHub OAuth callback — 0.16.21

## Implemented
- Android-native requests pass `native=1` to the OAuth start endpoint.
- Backend signs native-return marker into OAuth state, so callback destination is not user-controlled.
- Native callback routes return to `app.pothubself.vercel://oauth/github`; web sessions still return to Codelab.
- Capacitor Browser opens authorization; App URL listeners handle foreground and cold-start callbacks.
- Callback code is exchanged server-side; token storage continues using Android secure storage.
- Android manifest callback intent filter is added by `npm run android:sync` after Android platform exists.

## Android project setup
If generated Android platform is absent, run once: `npx cap add android`.
Then run: `npm run android:sync`.
The sync script adds the OAuth scheme filter to `android/app/src/main/AndroidManifest.xml`.

## OAuth provider configuration
Keep GitHub OAuth App callback URL on the HTTPS backend route, not the app scheme:
`https://<backend-host>/api/github/oauth/callback`.
The app scheme is `app.pothubself.vercel://oauth/github`.

## Verification caveat
Device testing is still required. GitHub authorization code is one-time and exchanged server-side; never embed the GitHub client secret in the APK.

---

<!-- source: NATIVE-UX-0.16.20.md -->
## MonyGist 0.16.20 — Native Android UX and repository ingestion

- Capacitor Android startup now applies monochrome status-bar styling, explicitly disables status-bar overlay, and measures the visible viewport with `visualViewport` to better fit fullscreen/keyboard/orientation changes.
- Native root/body viewport is constrained to the actual device viewport, disables browser overscroll bounce, and uses 16px input sizing to prevent Android WebView zoom.
- Google authentication on Android continues to use the native Firebase Authentication account picker (no Google redirect/popup flow).
- GitHub login is OAuth with GitHub and cannot offer a Google-style native account picker. A native deep-link callback requires server OAuth callback configuration plus Android App Links/custom scheme setup; this patch does not fake that or bypass OAuth security. The existing OAuth flow remains unchanged.
- Repository context is now emitted as smaller ~900KB text attachment parts and GitHub reads use concurrency 8 rather than 16, reducing giant attachment handling and network burst/rate-limit risk. The agent workflow already sends oversized text sources to provider in overlapping chunks, reads all chunks, and consolidates their evidence; this remains enabled for both chat and repository analysis.
- Downloads on Android continue to use Filesystem cache + native Share sheet, not browser download links.

## Verification

- `node scripts/check-native-dialogs.mjs`: run separately for the native popup guard.
- Full npm tests/typecheck/build require dependency installation; no `node_modules` is included and dependency installation was not verified in this environment.

---

<!-- source: PREMIUM-PRICING-0.16.22.md -->
## Premium pricing update — 0.16.22

- Weekly access: $2 per week, selectable duration (1–52 weeks).
- Monthly access: $5 per month, selectable duration (1–24 months).
- One-time checkout for selected quantity; manual renewal, no recurring charge.
- Backend records expected amount, unit, quantity and duration; payment verification checks amount/currency against stored transaction and activates Premium for the stored duration.
- Both Vercel serverless billing and Node server billing paths updated.
- Flutterwave API version is unchanged (V3 hosted checkout); this pricing update does not migrate V4.

---

<!-- source: PREMIUM-PRICING-AUTOSAVE-0.16.23.md -->
## Premium pricing and form draft autosave — 0.16.23
- Premium pricing: $2/week or $5/month, selectable duration, one-time charge, manual renewal.
- Pricing duration selection remains available (weeks 1–52; months 1–24).
- Added durable non-secret draft autosave for Forge build form, chat build request options, and Add Website form; drafts restore after navigation/reload and clear on successful dispatch/configuration.
- Credentials/tokens/secrets are intentionally excluded from autosave for security.

---

<!-- source: PREMIUM-RECOVERY-TRANSFER-0.16.24.md -->
## Premium recovery / account transfer — 0.16.24

- Active Premium users can generate a single-use account-transfer code.
- Codes are random, displayed once, copyable, and stored server-side as a SHA-256 hash.
- Generating a replacement code invalidates the previous code for that source account.
- Redeeming on another signed-in account is transactionally limited to one claimant.
- The recipient receives the original Premium expiry timestamp (no additional duration); if they already have a later Premium expiry, that later expiry is retained.
- On successful redemption, the source billing record is deactivated and source Premium custom claims are cleared; recipient Premium claims are refreshed.
- Codes are account transfer credentials: users should keep them private and use only on an account they control.
- Added API actions to both Vercel billing endpoint and the Node server: recovery-create and recovery-claim.
- Billing entitlement checks now treat an existing billing-user record as authoritative, so a transferred-away source account cannot continue to receive Premium through stale claims.

Validation: Node syntax check for Vercel billing handler and native-dialog guard passed. Full dependency build/typecheck not run because dependencies are not installed in this workspace.

---

<!-- source: REPOSITORY-LIMIT-IMPLEMENTATION.md -->
## GitHub repository Free/Premium allowance

- Free allowance: 10 repositories total, counting the account's existing repositories.
- Codelab counts repositories from GitHub pagination metadata, displays total and remaining allowance.
- Free Codelab listing is capped to the 10 most recently updated repositories.
- Creating a repository is blocked when Free has already reached 10; user receives upgrade message.
- Premium loads the accessible repository catalog (paged).
- Deleting a repo updates the displayed count; creating one increments it.
- Billing UI wording describes the same account-total policy.

Flutterwave V4 billing is not migrated in this patch. Official docs were inaccessible due DNS/network outage; current billing remains V3 rather than risking an incorrect V4 payment integration.

---

<!-- source: STUDIO-CODELAB-SITES-0.16.42.md -->
## Studio, Codelab permissions and website analytics — 0.16.42

- Reworked App Builder Studio into a repository-first, card-based mobile workflow with a custom repository picker, optional live-site manifest inspection, build output controls, and a sticky build action.
- Added optional Android manifest permission selection for notifications, location, camera, microphone, contacts, nearby Wi-Fi and vibration. The selected permissions are passed through the GitHub Actions dispatch and applied to the Android manifest during the build. A selected manifest permission does not install a native plugin or guarantee the feature works by itself.
- Configured GitHub OAuth to request `repo`, `workflow`, and `delete_repo` scopes for Codelab's repository editing, Actions workflow, and repository deletion features.
- Improved GitHub 403/404 guidance and fine-grained token setup instructions.
- Changed the Codelab editor header back action to return to the file list while a file is open, rather than leaving the repository workspace.
- Changed bulk Codelab commits to sequential commits of at most 20 files each. Progress is reported per chunk; a lost GitHub ref-update response is verified against the live branch before retrying. If a later chunk fails, already-published chunks remain committed and uncommitted files remain staged.
- Added a custom website analysis selector, a dedicated analysis view, score indicators, donut charts, per-signal bars and detailed findings.
- Preserved the existing project structure and root Vercel package manifest.

## Verification

- TypeScript/TSX transpile syntax checks: pass for all modified TS/TSX files.
- Native-dialog guard: pass.
- GitHub Android workflow YAML parse: pass.
- Full dependency-enabled Vite/TypeScript production build: not run; dependency installation timed out in this environment.

---

<!-- source: STUDIO-FULL-0.16.43.md -->
## App Builder Studio — full studio rebuild (0.16.43)

The Studio tab now follows the reference screen recording section by section:

1. Project chips (+ New) · Repository & web app (repo picker, live address, Discover, Branch / Commit / Workflow / Signing tiles, inspection findings, PWA credentials card)
2. Automatic app identity (name, package ID, version, version code, minimum version code, launcher name, icon, branch)
3. Native features — 10 permissions: Notifications, Location, Camera, Microphone, Contacts, Vibration, Bluetooth, Nearby Wi-Fi, Audio settings, Biometric hardware
4. Native app features — backend & sign-in survival settings (API base URL, path prefixes, sign-in mode, return scheme, web fallback URL, native compatibility report with RED/AMBER/GREEN and “I understand, build anyway”) and the 15 native features + 19-plugin Capacitor bridge list
5. Integration Engine (6 deterministic helper templates, atomic commit, UP TO DATE / OUTDATED status)
6. Link handling (Internal / External / Other rules + Phone, Email, SMS, WhatsApp, Maps presets)
7. Screen & gestures (engine, Standard / Fullscreen / Sticky fullscreen, predictive back, Play SHA-256)
8. More app info (theme + splash color, start URL, orientation, minimum Android, output APK/AAB/both, build type, checks, trusted domains, shortcuts) · Build status chips · sticky Build button

## What the build really does with each setting
Studio sends one JSON input (`studio_config`) to `.github/workflows/monygist-android-build.yml` (re-installed automatically on the next build).

| Setting | Effect in the build |
|---|---|
| 10 permissions | Written to AndroidManifest.xml (Bluetooth adds CONNECT/SCAN + legacy with maxSdk 30; Biometric adds USE_BIOMETRIC and the fingerprint feature) |
| Native features / bridge plugins | Matching Capacitor plugins installed at your project's Capacitor major version (non-fatal warning if one cannot be installed) + manifest permissions |
| Pull to refresh, edge swipe back, share sheet, downloads, vibrate, network events, Notification API, deep links | Small `pothub-autowire.js` injected into the bundled index.html (needs the matching plugin; `window.PothubNative.enable({onRefresh,onBack})` overrides gestures) |
| Incoming share target | SEND intent filters (text, images) |
| Internal link rules, trusted domains, web fallback URL | App-link intent filters + Capacitor `allowNavigation` |
| External / Other rules | Capacitor default (non-allowed links go to the browser / Android) — recorded, not separately enforced |
| Sign-in handoff | Return-scheme intent filter + Browser/App (or Firebase) plugins |
| API base URL | Exported as VITE_/NEXT_PUBLIC_/REACT_APP_API_BASE_URL for the web build |
| Orientation, predictive back, minimum Android (never lowered below the project's), launcher name, min version code | Manifest / Gradle / strings edits |
| Theme + splash colors | colors.xml + styles.xml + Capacitor backgroundColor |
| Fullscreen / Sticky fullscreen | System bars hidden in MainActivity.java (stock Capacitor activity or one with onCreate) |
| Shortcuts | res/xml shortcuts (needs a live address) |
| Play SHA-256 | Prints the assetlinks.json to publish in the run summary |
| Firebase features | google-services.json copied from the repo when found |

The run summary lists what was **Applied** and what was **Skipped** (and why).

## Differences from the reference recording (on purpose)
- No credit badges: Pothub builds run on your own GitHub Actions minutes.
- Trusted Web Activity is shown but disabled: Pothub's workflow only builds with Capacitor.
- Start URL and API path prefixes are stored with the build config but do not change the bundled app yet.
- Integration helpers live in `src/pothub-integrations/` and read plugins from `window.Capacitor.Plugins` (no static imports, so they cannot break a web build).

## Verification
- Studio config logic: assertions pass (`src/repo/studioConfig.test.ts`, also run directly in Node).
- Workflow YAML parses; the embedded Python/Node steps were run against a mock Capacitor Android project (manifest, styles, strings, shortcuts, gradle, MainActivity, capacitor.config.json, index.html all produced as expected).
- TSX type-checked against stub React/GitHub modules only. Full `npm run build`, a real GitHub Actions run and on-device testing were NOT run here.

---

<!-- source: VERCEL-VITE-BUILD-FIX.md -->
## Vercel Vite build fix

This patch makes CI/Vercel installation explicitly include `devDependencies` (where Vite and TypeScript are declared), and uses the repository's `npm run build` script rather than an overridden direct `vite build` command.

## Vercel project dashboard must match the repository configuration

- Root Directory: `.` (the repository root; this ZIP contains the current app package at root)
- Install Command: `npm install --include=dev --no-audit --no-fund`
- Build Command: `npm run build`
- Output Directory: `dist`
- Framework Preset: `Vite`
- Redeploy with **Use existing Build Cache** disabled once

If the dashboard's Build Command override is still set to `vite build`, clear/replace it with `npm run build`; dashboard overrides can take precedence over `vercel.json`.

A `package-lock.json` could not be generated in this environment because the npm registry is unavailable and dependencies are not cached. Generate and commit it locally with `npm install --include=dev` when network access is available.

---

<!-- source: WIRE-UP-0.16.19.md -->
## PotHub 0.16.19 — deployment task collapse and attachment multimodality

## Implemented
- GitHub and Vercel Analyze popups now collapse instead of aborting their active analysis/fix operation.
- Collapsed processing card is clickable to reopen the same mounted panel with its current messages, timeline, progress, prepared repair, and result state.
- Stop task is a separate explicit action and now asks for confirmation; it aborts the active request.
- GitHub and Vercel deployment tab components stay mounted while switching tabs so in-progress panel state is retained.
- Shared attachment preparation preserves image/audio/video attachments and keeps scanned PDFs when text extraction is unavailable, allowing provider capability routing instead of dropping media.
- Multimodal routing includes Gemini image/PDF/audio/video, OpenAI image/PDF, and Anthropic image/PDF handling; provider-specific request payloads added for OpenAI images and Anthropic image/PDF blocks.
- Shared agent tone prompt asks for natural support-style conversation, contextual apologies, casual reactions, and verified success claims only.
- Added attachment reader and provider capability routing tests.

## Verification
- Typecheck/build/test were attempted, but the repository has no package-lock and dependencies were not available in the execution environment. `npm ci` cannot run without a lockfile; `npm install` timed out. Build and tests therefore remain unverified here.

## Limitation
- Collapse/reopen and GitHub/Vercel tab switching retain the running task in the current app session. A full app/page reload or leaving the Deployment page still cannot recover an in-flight repository analysis; durable background execution and persisted task restoration require a server-side task manager or equivalent resumable job infrastructure, not merely browser component state.

---

<!-- source: WORKSPACE-QUALITY-NOTES.md -->
## Pothub 0.8.0 workspace quality notes

## Delivered in this patch
- Reworked signed-out welcome page into a code-editor inspired, responsive layout.
- Added consolidated composer dropdown actions for files, deep research, developer mode, file creation, and Codelab.
- Expanded accepted file types; the attachment picker accepts all file types while media remains intentionally unsupported.
- Expanded text output extension detection for explicitly requested text/code/config formats.
- Workflow timeline now includes step events and full current step labels.
- Codelab Git blob uploads are batched in groups of four and show progress. Individual Git blobs are kept intact; the GitHub REST Git Data API does not support splitting one file blob into partial commits.
- Capacitor back navigation returns to the root route before app exit.

## Limits / transparency
- Universal file formats are not technically possible: proprietary, encrypted, scanned, binary and unsupported formats may not be readable or constructible without dedicated libraries, native encoders, or source tooling. The app provides best-effort text extraction and text-based output generation.
- Terminal progress is a workflow awareness feed, not an unrestricted local shell. Actual shell execution needs a sandbox and explicit permission design; do not execute arbitrary model-generated commands on a user's device.
- GitHub blobs are uploaded whole. The workspace limits edited files and batches multi-file blob uploads to keep the workflow responsive.
- Build and full integration tests were not run because npm installation timed out.

## Unreleased
- Site verification tag is now self-closed (`<meta ... />`) so Blogger and other XML-based templates accept it (fixes "The element type "meta" must be terminated by the matching end-tag").
- Android release signing is done remotely: build jobs upload the finished APK/AAB to the MonyGist signing server (`/api/android/sign`), so the release key stays on the server and no repository secrets are needed. See docs/SETUP.md.
- Codelab commits: workflow files (.github/workflows) are committed last in their own commits, so a missing workflow permission no longer blocks every other file; a failed commit now names the chunk and first file; "Create branch" resolves its base branch with the same robust lookup as commits.
