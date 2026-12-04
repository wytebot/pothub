# MonyGist — text-first AI and developer workspace

MonyGist is a free, BYOK (bring-your-own-key) text AI app for chat, writing, research, code, document analysis and GitHub-based development. MonyGist does not sell subscriptions or include model credits. Providers may charge for API use.

## Product scope
- Text-only AI. Image/video generation, image/video editing, media studios and media attachments are disabled in the active UI and chat flow.
- Text providers: OpenAI, Google Gemini, Anthropic (Claude), xAI, DeepSeek, Mistral, Groq, OpenRouter and Together AI. Provider keys are encrypted locally (Web Crypto in browsers; secure storage in Capacitor Android). They are sent to the MonyGist server only for a background job (see below), never for search or crawl.
- Automatic text-model selection and fallback, streaming, continuation handling, file-aware coding, local file conversion, optional web research and citations.
- Web search and site crawling are available without MonyGist subscriptions. Site Tools saves 1 website on Free and up to 5 on Premium.
- Codelab reads repositories and files directly from GitHub, edits in-memory buffers with multi-file tabs, line numbers, indentation, find/replace, line-level diff, staged changes, staged deletions, multi-file commits, branch selection/creation, new files, repository creation and recent commit history. The GitHub token is saved on the device (secure storage on Android, browser storage on the web) and is never stored by MonyGist servers. Codelab has no AI chat; use Ask MonyGist for that.
- Deployments has two menus, GitHub deployment and Vercel deployment. Each shows build steps and build logs; for a failed build, Analyze opens a chat where the configured agents read the repository and the logs (a faded live timeline shows the agents and terminal actions) and explain the bug, and Fix locates the affected files, writes the corrected code and commits it. Ask MonyGist can read repositories you tag with @. **Fix & commit** (new in 0.16.46) writes the fix, has a second agent review it, checks the branch has not moved and commits it to the failing branch in one commit; free accounts get 5 fixes, Premium is unlimited, and a repair ZIP is always available. See "Free fixes and automatic commit" below.

## Codelab current capabilities and limits

Codelab includes repository listing/creation, recursive file exploration, branch switching/creation, text-file reading/editing, working tabs with in-memory buffers, basic line-numbered editor, tab indentation, auto-indent, keyboard shortcuts (Ctrl/Cmd+S to stage and Ctrl/Cmd+F to open find), find/replace, wrap toggle, line-level diff, staged file changes and staged deletions, batch commits using GitHub Git Data API, and recent commit history. Code can be handed to MonyGist chat for AI debugging/review. Repository content is not stored server-side.


The editor is intentionally lightweight to keep the app simple and mobile-friendly. It does not yet include a full Monaco/VS Code editor engine, language servers, semantic syntax highlighting, terminal/build runner, live preview, merge conflict resolution, rename/move, pull-request creation/review, or OAuth GitHub login. The token is a manually entered fine-grained GitHub PAT. Use access restricted to selected repositories with **Contents: read/write** and **Metadata: read**; repository creation needs the corresponding account permission. Disconnect/reload clears token and working buffers. Staged commit failures leave the staged changes available for retry. GitHub branch-protection or permission rules can reject commits; follow the surfaced error message and retry on a permitted branch.

## Web research API
The backend exposes authenticated `/api/search` and `/api/crawl` endpoints only. Search/crawl queries and API keys are not stored in server-side logs. Shared Firestore rate limits are used when Firebase Admin credentials are configured; otherwise the server uses process-local rate limits. Crawl limits are intentionally bounded.

## Install and run

```sh
npm install
npm run dev
npm run build
npm test
```

## Capacitor Android

```sh
npm run build
npx cap add android # only on first setup
npm run android:sync
npx cap open android
```

Codelab and Deployments call GitHub's HTTPS API from the browser/WebView, so they work in the PWA and the Capacitor app. GitHub OAuth needs the MonyGist web backend (`api/github/oauth/*`) and GitHub client settings. Vercel uses a personal access token stored on-device and verified through `api/vercel/*`; no Vercel OAuth app secrets are required.

## Research backend

```sh
cd server
npm install
npm run typecheck
npm test
npm start
```

Set `APP_ORIGIN` and optional `EXTRA_ORIGINS`. Firebase Admin credentials are required to verify Firebase sign-in tokens. When Firestore is available, shared rate limits are stored there; if the Firestore rate-limit transaction fails, the process-local limiter is used. The service verifies Firebase sign-in tokens for search/crawl.

## Build verification note
The source changes were syntax-checked, but a complete install/build/test/Android validation could not be run in this environment because dependency installation timed out and `node_modules` was unavailable. Codelab's GitHub API actions have not been live-tested with a real token. Do not treat this archive as a release-verified APK.

## Codelab 0.7.0 workspace upgrades
- Multi-tab in-memory editing so switching between opened files preserves changes without persistent storage.
- Stage and unstage individual files; stage file deletion; create new files.
- Commit all staged file changes in a single Git commit using GitHub Git Data API (blob/tree/commit/ref flow).
- Line-number gutter, indentation, auto-indent, keyboard stage/find shortcuts, find-next and replace/replace-all, line-wrap toggle.
- Line-level diff for manageable files; bounded fallback for very large comparisons.
- Recent commit history and quick open repository on GitHub.
- Better GitHub error messages for expired token, permissions, rate limits, missing files and validation errors.



## MonyGist 0.8.0 quality update

- Coding-focused welcome/sign-in screen with responsive preview-style code card.
- Composer tools consolidated in the attachment dropdown: attach files, deep research, developer mode, create-file prompt and Codelab shortcut.
- File picker accepts all types; supported text/document/archive formats are extracted locally. Binary, encrypted, scanned and unsupported proprietary formats may yield limited text extraction.
- Output format detection now accepts explicitly named arbitrary text-file extensions. It cannot synthesize arbitrary binary formats without a native encoder/compiler.
- Terminal workflow feed shows all agent steps rather than hiding step events.
- Codelab staged file uploads are batched four files at a time with progress; single blobs remain intact because GitHub Git Data API creates whole blobs, not partial file commits.
- Capacitor back behavior returns to the app's root route before exiting.

Verification note: dependency installation timed out in this environment; full build, browser e2e and Android APK checks were not run.

## Codelab 0.9.0 workspace additions


- A browser sandbox terminal provides `help`, `pwd`, `ls`, `cat`, `git status`, `git diff`, `npm run` (script inspection), `preview [file.html]`, `run [file.js]`, `audit`, and `check`.
- JavaScript execution uses a worker inside a sandboxed iframe with a 4-second UI timeout and CSP that blocks outbound connections. The runner has no Node.js APIs, filesystem, package installation, or shell access.
- HTML preview runs in a sandboxed iframe; external assets may load, but the preview cannot access the parent application's origin.
- `audit` performs an offline heuristic scan of opened/staged files for possible hard-coded credentials/private keys, dynamic code execution, DOM injection, shell invocation patterns, HTTP URLs and TODO/FIXME markers.
- `check` runs the local JSON parse checks and audit heuristics. It is not a compiler, test runner, dependency audit, or full security scanner.
- Context-aware AI actions include reviewing opened/staged workspace files and explaining project structure. Source context is clipped to a bounded 48,000-character budget before being sent to the configured model provider; the UI notes when that budget is reached.
- Create Pull Request opens GitHub's PR flow by calling the API directly using the connected token. The target branch must differ from the current branch.

These features are browser-side and do not add a hosted compute requirement or an inference bill for MonyGist. BYOK model calls are still paid by the user's configured provider if that provider charges. A full OS shell, npm installs, native compilation, Docker, arbitrary Python/Java/C/C++ runtimes and live development servers are intentionally not emulated; use a local terminal for those tasks until an actual isolated runtime is integrated.

## Website diagnosis and Pro site limit (0.10.0)

Website tools are split into separate hash routes: `#/sites` (configuration), `#/sites/backlinks` (per-configured-site followed-link snippet), `#/sites/diagnosis` (run a crawl), and `#/sites/diagnosis/results` (session-only report). Reports are held in `sessionStorage` and cleared when the browser session ends; site configuration remains in local storage. The generated snippet links to MonyGist, uses the configured site label in its title attribute, and omits `rel=nofollow` so it is an ordinary followed link by default. Publishing it on an owned site is not a ranking guarantee and should be transparent.

The website limit is 1 site for Free and 5 sites for Pro. Pro UI eligibility reads signed Firebase custom claims (`premium`, `pothubPro`, `pothubPlan: "pro"`, or `plan: "pro"`). This is a client-side UX limit for locally stored configuration, not a security boundary. An optional `VITE_PREMIUM_URL` can point to a hosted checkout page; the current source has no billing/checkout backend, so payment activation and claim assignment must be configured before selling Pro. Do not put secret checkout credentials in Vite environment variables.

Codelab and Deployments stay behind the GitHub connect screen. The GitHub and Vercel tokens are kept on the device (Android secure storage, or browser storage on the web) and are never stored by the MonyGist server; the Codelab workspace component remains mounted while navigating so users don't have to reconnect within the same app session.


## Premium billing

MonyGist Premium billing uses a server-created Flutterwave hosted checkout. The server verifies the transaction against Flutterwave before updating the Firebase custom claim and Firestore entitlement. The app never accepts client-reported payment success. Configure billing using `server/.env.example`; secrets must remain server-side. The checkout integration currently uses Flutterwave hosted checkout v3 (`POST /v3/payments`), not the Flutterwave v4 charge APIs. Do not deploy as a v4 integration until the OAuth, payment-method setup and v4 orchestration flow are completed and tested against the merchant account.


## Background jobs

Answers are generated by the MonyGist server (`server/src/jobs.ts`), so they finish even if the user closes the app, switches apps or loses signal. The app submits the job (`POST /api/jobs`), follows it (`GET /api/jobs/status`), and on reopening picks up any job still recorded in `localStorage` (`jobs.pending.v1`) and shows the result in the right chat. Users can switch it off in Settings; if the server cannot take a job the app runs it on the device instead.

- The server must be a long-running Node process (the existing `npm start`), not a serverless function, because jobs continue after the HTTP response. Jobs time out after 45 minutes.
- The provider key is held in memory for the one job, never written to Firestore or logs, and cleared when the job ends. Only the result (text) is saved to Firestore (`jobs/{id}`, 48 h) so it survives a restart; a job that was running during a restart is reported as interrupted.
- Add a Firestore TTL policy on `jobs.expiresAt` to delete old results. The existing `firestore.rules` already block all client access; only the server (Admin SDK) reads and writes `jobs/*`.
- A notification can only be shown while the app process is alive; after the app is closed the finished answer is waiting when it is reopened. Web/Android push notifications would need FCM and are not included.
- Providers that block browser requests (CORS) still work for background jobs, because the server makes the call.


### Codelab GitHub OAuth (Vercel functions)

GitHub sign-in and the website tools run as Vercel serverless functions in this repository's `api/` folder, so they use the environment variables of the **Vercel project that hosts the site**. Nothing here needs the separate Node API server. Set these in Vercel (Production and Preview), never with a `VITE_` prefix, then redeploy:

- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `GITHUB_CALLBACK_URL` — optional. If set, it must be `https://<your-vercel-domain>/api/github/oauth/callback`; if not set, that URL is derived from the site's own address.
- `SITE_VERIFY_SECRET` — optional. Signs website-verification tags; falls back to `GITHUB_CLIENT_SECRET`.

In the GitHub OAuth App settings, set **Authorization callback URL** to `https://<your-vercel-domain>/api/github/oauth/callback`. OAuth state is short-lived and bound to the signed-in MonyGist user (Firebase ID token verified in `api/_lib/auth.js`). The access token is returned to the client for this session only and is not stored. Codelab also keeps its personal-access-token fallback. The older `/api/github/oauth/*` routes in `server/` are no longer used by the app.

`VITE_API_URL` must still be the address of the Node API server (search, crawl, background jobs, billing, citations). If it points at the website itself, those calls return a web page and the app now says so.

### Backend keys (recommended)

The API key never goes into the app. The person who runs a backend sets four environment variables there, deploys it, and pastes its address into **AI Providers → Connect your backend**. The app stores only the address and the provider/model the backend reports.

Create four environment variables on the backend (Vercel project or any host) and name them however you like: one for the provider (`openai`, `gemini`, `anthropic`, `xai`, `deepseek`, `mistral`, `groq`, `openrouter` or `together`), one for the API key, one for the model(s) (for example `gemini-4-argon,gemini-2.5-flash,gemini-2.0-flash`), and one listing the Google email(s) you sign in to MonyGist with, comma separated. For the model variable, list model IDs in priority order separated by commas. The gateway retries the next listed model on rate limits and transient provider errors (408, 429, 500, 502, 503, 504), and reports the final response if all attempts fail. Variable names are accepted as typed (case-sensitive), provided they are valid environment-variable identifiers and not reserved platform/system names. Redeploy, then in **AI Providers → Connect your backend** paste the address and type the names you chose. Use **Add another set of variables** to connect more than one provider or key on the same backend. A name left empty falls back to the backend's own setting (`POTHUB_PROVIDER_ENV`, `POTHUB_API_KEY_ENV`, `POTHUB_MODEL_ENV`, `POTHUB_ALLOWED_EMAILS_ENV`) and then to `POTHUB_PROVIDER`, `POTHUB_API_KEY`, `POTHUB_MODEL`, `POTHUB_ALLOWED_EMAILS`. Names that start with `VERCEL_`, `AWS_`, `GITHUB_`, `FIREBASE_`, `GOOGLE_`, `NODE_`, `NPM_` or `FLW_` are refused.

The simplest backend is this repository itself: deploy it to Vercel (or use the MonyGist project you already have), add the four variables, and paste that project's address. Its `api/agent/` folder is the backend. One backend uses one provider and an ordered model fallback chain; connect additional backend sets to use additional providers or keys.

What the backend enforces (`api/_lib/agent.js`, tested in `agent.test.js`):

- Only a verified Google sign-in whose email is in the allowed-emails variable may use it. **If that variable is empty the backend is closed.**
- It forwards only chat and model-list calls, only to the fixed provider address selected by that backend. The app cannot pick the provider or destination; the backend substitutes the configured model chain and retries in order, so backend owners control provider/model usage.
- `GET /api/agent/info` returns the provider, model and the names of any missing variables, never the key. Replies stream back unchanged; each call may run up to 60 seconds and carry up to about 4 MB.
- Calls from the MonyGist web app and the Android app are allowed by default (CORS); other websites are not.

Any other platform can act as a backend by serving `GET {address}/api/agent/info` and `POST {address}/api/agent/proxy` (body `{url, method, body}`, header `Authorization: Bearer <Firebase ID token>`, verified against Firebase project `pothub-ca2a1`) with the same rules.

The app sends the person's Firebase sign-in token to the backend address they paste, so only connect a backend you control. Backend connections run from the device through the backend, not as background jobs on the API server (it would need the real key). `VITE_ALLOW_DEVICE_KEYS=false` at build time removes the option of storing a key on the device; keys already saved keep working until removed.

### GitHub cloud repair jobs

When a coding/repair request is sent with a persistent `@` repository tag, MonyGist automatically checks for its cloud agent workflow and runner script. Missing files are installed without overwriting existing non-MonyGist files, then the workflow is dispatched on the repository default branch. The workflow runs on GitHub Actions after the app is closed. Configure `MONYGIST_API_KEY` as a repository secret for a single-provider model chain, and `MONYGIST_PROVIDER`/`MONYGIST_MODEL` as repository variables. For cross-provider fallback, list providers and model IDs in equal-length comma-separated arrays (paired by index) and configure provider-specific secrets such as `MONYGIST_OPENAI_API_KEY` and `MONYGIST_ANTHROPIC_API_KEY`. GitHub token permissions must allow repository contents and workflow dispatch; if permission is denied, the job is not queued and the UI reports the failure. Existing unrelated agent files are not overwritten.

### Chat platform actions

Tag a GitHub repository with `@` and use explicit requests such as `set GitHub variable BUILD_MODE=production`, `run workflow deploy.yml on branch main`, or `show GitHub workflow runs`. GitHub variable writes and workflow dispatches require confirmation and use the tagged repository. Variable names/values must be non-sensitive; secret-like names are blocked. Vercel chat actions include `set Vercel variable FEATURE_FLAG=on` and `show Vercel deployments`; they use the currently selected Vercel project, write plain variables across Production/Preview/Development after confirmation, and never accept secret-looking variable names. These actions require the corresponding GitHub or Vercel connection.

### Configured websites

Everything for a site lives on one card: add the site, verify ownership with `<meta name="pothub-site-verification" content="pothub-…">` in the home page `<head>` (`/api/sites/verify-token`, `/api/sites/verify`), tick **Allow MonyGist to crawl this site**, then run diagnosis (`/api/sites/diagnose`, which re-checks the tag first). Ticking the box also shares short excerpts for citations through the API server (`/api/publishers/crawl`); unticking removes them. Backlink snippet, verification and results sit behind the dots button on each card. The old Backlink snippets, Website diagnosis, Diagnosis results and Crawl & citations pages were removed; their old links open Configured websites.

### Research crawling and citations

The old Crawl & citations page was removed. During web-assisted research, MonyGist crawls the top search results and follows relevant links within bounded depth and request limits. It also crawls up to two configured websites only when ownership is verified and the person has enabled **Allow MonyGist to crawl this site**. Opt-in publisher excerpts can be relevance-matched through the shared index and cited in the consolidated `SOURCES` control. Source links are ordinary follow links; citations/referrals are not guaranteed.


### Codelab workspace additions

Codelab supports repository browsing, folder navigation, file filtering, multi-tab editing, find/replace, diff view, staged changes, commit/push, branch switching and creation, commit history, pull-request creation, offline code audit, workspace checks, a restricted sandbox runner, and HTML preview. Additional workspace actions include creating folders via `.gitkeep`, duplicating files, moving/renaming files, importing text files or ZIP archives, and exporting a bounded ZIP snapshot. Import is capped at 20 MB total and 1 MB per text file; ZIP exports are capped at 20 MB and process up to 250 repository files.

## Publisher index and Premium pricing

Crawl & Citations offers an opt-in shared publisher index. It stores only compact page metadata/excerpts in Firestore (up to 6 pages per domain, 1,200 characters of page text each, 3 publisher domains per account, 12 documents read per search, and 30-day expiry metadata). Search results are relevance-filtered before being added to research citations. Configure Firestore TTL for `publisherSites.expiresAt`, `jobs.expiresAt`, `rateLimits.expiresAt`, and pending `billingTransactions.expiresAt` as described in `docs/SETUP.md` (Billing setup); expiration metadata alone is not automatic deletion. Site ownership verification is not yet implemented.

Premium pricing defaults to **$4.99/month** or **$45/year** (annual savings approximately 25%), with manual renewal. Configure `PREMIUM_MONTHLY_AMOUNT`, `PREMIUM_YEARLY_AMOUNT`, and `PREMIUM_CURRENCY` on the server. The Flutterwave merchant account must support the configured currency before live checkout.

## Server-authoritative file-analysis quota

File attachment analysis allowance is enforced by the server using Firebase Authentication and a Firestore transaction. Free users share 20 analyses across devices per rolling five-hour window; Premium users are unlimited (the message attachment picker still allows at most 20 files per message). The client only displays server-reported usage and does not write quota counters locally. Quota records use `expiresAt` and are intended to be TTL-deleted after the allowance window plus retention.

Enable Firestore TTL for the `fileAnalysisQuota` collection group on field `expiresAt` in Firebase Console (Firestore TTL). TTL deletion is asynchronous. The app fails closed when the quota service cannot be reached: file analysis cannot be submitted until allowance is verified.

## Free fixes and automatic commit

The **Fix & commit** button in the deployment Analyze panel repairs a failed build and commits the repair to the failing branch (one commit, so Vercel or GitHub Actions rebuilds it). Free accounts get **5 fixes for the life of the account** (`FREE_FIX_LIMIT` on the API server, default 5); Premium is unlimited. A fix is reserved just before the commit, confirmed once the commit exists and refunded if the commit fails, so only committed fixes count. The repair ZIP stays free and is the fallback whenever a fix is not committed.

How quality is protected:

- **Small, relevant context.** Heavy files (minified, generated, data, archives, vendored folders, anything over 150k characters for a named file or 60k for others) are never sent to an agent. A large file is shown as excerpts around the lines the log names and edited with search/replace blocks, never sent whole. The analysis sends at most about 24k characters of files, the log tail is capped at 8k characters, and later files are written knowing the earlier changes of the same fix.
- **Checks on every file.** Complete files only (no placeholders or truncation), valid JSON, balanced brackets, no new secrets, no suppression comments or new `any` types, no loosened `tsconfig`, no import of a file that does not exist, no damaged `package.json` (and a warning when dependencies changed but the lock file did not).
- **A second agent reviews the diffs** against the error. If it objects, the fix is written again once with its objections; if it still objects the fix is not committed and the ZIP is offered.
- **Not committed unread:** changes to workflow, `.env` or lock files, more than 8 files or about 600 changed lines, more than 2 deleted files, or a deleted test go to the repair ZIP instead.
- **Branch guard.** Before committing, every file the fix replaces is read again; if it changed on the branch the fix is not committed. **Undo commit** restores the previous contents (only while the fix is still the newest commit).

Server endpoints: `GET /api/fixes/quota`, `POST /api/fixes/reserve`, `POST /api/fixes/refund`, `POST /api/fixes/confirm` (Firestore `fixQuota/{uid}` and `fixReservations/{id}`; enable TTL on `fixReservations.expiresAt`). Note that the model calls and the GitHub commit run in the user's browser with the user's own keys and GitHub token, so the allowance gates the feature in the app; it cannot stop someone who builds their own client.

## Guest/public app access

The root workspace renders for signed-out visitors with sign-in in the top bar. Protected tools remain behind authentication. The static HTML shell contains basic product descriptions, metadata, and structured SoftwareApplication data so non-JavaScript crawlers have a limited public introduction.

## Engineering Agent isolated project checks

MonyGist's Engineering Agent can prepare a sanitized copy of an uploaded ZIP, overlay reviewed files, and attach a merged project archive. To execute real build/test checks, deploy the separate Docker runner in `sandbox/runner` on a dedicated host and configure `ENGINE_RUNNER_URL` and `ENGINE_RUNNER_TOKEN` in the MonyGist API service. Runner setup, engine image builds, security limits and deployment steps are documented in `sandbox/runner/README.md`. Until that service is deployed, the app clearly reports sandbox checks as unavailable and does not claim builds/tests were executed.

## Phone-only deployment of the isolated engineering sandbox

The sandbox runner is deployed by GitHub Actions when the repository's runner files are pushed. Follow [`docs/SETUP.md`](docs/SETUP.md) (Mobile deploy) from GitHub mobile to configure the optional SSH-based deployment secrets and the Vercel backend URL/token. CI checks the app, API and runner. A dedicated Docker host and DNS domain are still required for secure project execution; this is not a free serverless Docker deployment.


### Native cloud builds (MonyGist 0.16.4)

Tag a repository with `@` in chat and ask for an APK/AAB. MonyGist opens checkboxes for framework, outputs, native capabilities and quality checks, then dispatches to GitHub Actions. Builds and artifacts are tracked in Deployments → Cloud Builds, including step timeline and log excerpts. Failed logs can be transferred to chat for automatic AI explanation and repair. Free code repair artifacts are ZIPs for manual upload; Pro automation commits verified repairs. Existing `POTHUB_` Forge environment variables are not renamed.

## 0.16.9: Engineering Agent + persistent sandbox

ZIP-attached Engineering Agent tasks now use a bounded tool loop (inspect/list/search, write/delete, run commands, finish) and a separate review stage. The agent's file operations are limited to a sanitized project workspace. Remote commands use the dedicated isolated runner when deployed; otherwise the agent reports that execution is unavailable and can continue static editing/review. It returns a reviewed ZIP/patch rather than pushing changes to GitHub.

Codelab's terminal now supports persistent remote sessions (Pro): **Start remote**, `remote <command>`, **Sync remote**, and **Close remote**. See `docs/SETUP.md` (Persistent sandbox) and `sandbox/runner/README.md` for runner deployment and required server-only variables. The command session is network-disabled; bounded dependency setup happens in separate install containers.

Optional JS-heavy crawling can use a server-configured Browserless-compatible endpoint via `CRAWL_BROWSERLESS_URL` and `CRAWL_BROWSERLESS_TOKEN`. Configure renderer egress firewall rules to block private/internal targets. PDF text extraction remains unsupported.

Flutterwave remains unchanged in this release, as requested.

### MonyGist Cloud Agent (0.16.10)

Cloud coding tasks use GitHub-hosted Actions jobs. Configure the provider and encrypted key per repository in Deployments → GitHub → MonyGist Cloud Agent; the managed workflow is installed automatically on first dispatch. The panel monitors run status, job steps/logs, and supports cancel/retry. Agent repair patches and summaries are uploaded as 14-day artifacts. This cloud repair flow does not require a separate runner VPS; the optional Codelab remote-shell service remains a separate interactive workspace feature.

See `docs/CHANGELOG.md` (cloud agent GitHub flow, 0.16.10) for setup, permissions and limitations.
