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

# Codelab redesign (0.12.0)

- Codelab is now three screens: Repos (continue card, stats, filter chips, repo cards, new repo), Workspace (folder/file tree with expandable folders, horizontal tool bar, commit bar) and Editor (opens inside the workspace with the editing tool bar and file tabs).
- Vercel, GitHub, branches, pull requests, quality, sandbox, export, settings, add license and delete actions moved into one more menu.
- Wired to the existing GitHub, staging, commit, sandbox and Capacitor logic; no behavior was removed.
- Typechecked Codelab.tsx for syntax and unused variables only (dependencies are not installed here); run npm run build before deploying.

# Codelab tool navigation wiring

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
