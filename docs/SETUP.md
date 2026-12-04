# Setup guides

Consolidated from the former standalone setup notes.

---

<!-- source: BILLING-SETUP.md -->
## Pothub billing deployment guide

## Current integration scope

This package implements server-authoritative Premium entitlement using Flutterwave v4 OAuth and direct-card orchestration. Card fields are encrypted in the browser with the v4 AES-256-GCM field encryption scheme before transmission; the server never stores raw card data, CVV, PIN, or OTP. Renewal is a manual one-time payment for the selected access duration; no payment plan or recurring charge is created. Validate this integration with the merchant sandbox before production.

## Server-only environment

Set these values on the server deployment (never in VITE_ variables or the client build):

- `FLW_CLIENT_ID`: v4 OAuth Client ID for the selected environment.
- `FLW_CLIENT_SECRET`: v4 OAuth Client Secret; server-only.
- `FLW_ENCRYPTION_KEY`: v4 AES-256 encryption key from the same environment. It is returned to the browser solely to encrypt card fields; never use it to authorize API calls.
- `FLW_ENVIRONMENT`: `sandbox` or `production`; must match the credentials.
- `FLW_WEBHOOK_HASH`: strong random value configured as Flutterwave webhook secret hash.
- `APP_ORIGIN`: exact canonical app origin, no trailing slash.
- `PREMIUM_WEEKLY_AMOUNT`: weekly Premium amount (default 2).
- `PREMIUM_MONTHLY_AMOUNT`: monthly Premium amount (default 5).
- `PREMIUM_CURRENCY`: defaults to USD; must be supported by your Flutterwave merchant account. Weekly access is 7 days; monthly access is 30 days. Each renewal is a separate one-time payment.
- Firebase Admin credentials via `FIREBASE_SERVICE_ACCOUNT` or `GOOGLE_APPLICATION_CREDENTIALS`.


## Flutterwave dashboard

1. Use test mode and complete simulated payments first.
2. Set webhook URL to `<API_ORIGIN>/api/billing/webhook`.
3. Set the webhook secret hash to the same `FLW_WEBHOOK_HASH` value.
4. Enable the payment completion event (`charge.completed`).
5. Test pending, failed, cancelled, duplicate webhook, successful payment, and mismatched amount/currency.
6. Complete Flutterwave KYC and use live keys only after test cases and the deployment review pass.


## Firebase

- Admin SDK must have access to Firebase Authentication and Firestore.
- Firestore client rules remain deny-all; billing records are server-only.
- Optional: configure Firestore TTL on `billingTransactions.expiresAt` for pending checkout cleanup. Verified transactions should not be removed by the pending-record TTL. If using TTL, add a separate pending-expiry field or use a scheduled cleanup that deletes only records where status is still `pending`.
- Firebase custom claim `pothubProUntil` is a Unix timestamp in seconds. The site limit code checks expiration locally. Clients should refresh ID tokens after entitlement activation.

## Deployment checks (mandatory before production)

- Ensure `APP_ORIGIN` is the HTTPS production origin and CORS is configured for it.
- Test server rate limits and webhook signature rejection.
- Check Firestore billingTransactions for only UID, amount/currency, transaction reference/id, status and timestamps; never store card data or OTP/PIN.
- Run `npm ci` at repository root and in `server/` where lockfiles exist; run root `npm run typecheck`, `npm test`, `npm run build`, and server `npm run typecheck`, `npm test`.
- Test the v4 charge callback in desktop browser and Capacitor Android. Confirm an ID token refresh is required for custom claims.
- Validate entitlement duration, renewals (each successful payment extends from the current expiration), and expired entitlements.
- Configure backups, monitoring, webhook retries and a payment reconciliation process.
- Do not claim production-ready until all tests above pass with a real Flutterwave test merchant account and Firebase deployment.


## OTP / PIN

Flutterwave v4 may require a bank PIN, OTP, AVS address, or redirect challenge. PINs are encrypted in the browser and OTPs are sent only to the provider authorization endpoint; they are not written to Firestore. The customer must only enter a PIN/OTP when the issuer specifically requests it.

## Publisher index storage and cost controls

The opt-in publisher index uses Firestore only; it does not upload files, images, full HTML, backups, chat history, or AI attachments. Each publisher document is capped at 6 pages with 1,200 extracted text characters per page, a 180-character summary and 160-character title. The index is capped at 3 domains per account, a bounded 12-document scan per publisher search, a 5-minute in-process query cache, and rate limits. Published documents expire after 30 days; rate-limit records have expiration fields too.

**Enable Firestore TTL in Firebase Console → Firestore → Time-to-live (TTL)** for the `publisherSites` collection group using the `expiresAt` field. TTL deletion is not immediate and the expiration field alone does not delete records. Review costs and remove the publisher index if you want it disabled. Configure TTL for each collection group with the following commands (in the selected Google Cloud project):

```bash
gcloud firestore fields ttls update expiresAt --collection-group=publisherSites --enable-ttl
gcloud firestore fields ttls update expiresAt --collection-group=jobs --enable-ttl
gcloud firestore fields ttls update expiresAt --collection-group=rateLimits --enable-ttl
gcloud firestore fields ttls update expiresAt --collection-group=billingTransactions --enable-ttl
```

Verified billing transactions remove `expiresAt`, so TTL applies only to pending records. Publisher content is shared for relevant source discovery; do not publish private or copyrighted content you lack permission to share. Domain ownership verification is not implemented yet—publish only sites you own or have permission to manage.

Firestore remains the small metadata store. Large files and media should remain on-device or in an external object-storage service with explicit size limits, not Firestore documents. Background-job results are capped at 100,000 characters in Firestore (the live process can retain more in memory); this keeps job documents well below Firestore's document-size ceiling. Configure TTL for `jobs.expiresAt` (48 hours), `rateLimits.expiresAt` (short-lived), and `billingTransactions.expiresAt` (pending-only; verified payments remove the expiry) as well as publisher sites. TTL may delete after a delay.

---

<!-- source: BILLING-VERCEL-SETUP.md -->
## Pothub Pro billing (Vercel)

The billing routes are deployed as Vercel serverless functions at `/api/billing/status`, `/api/billing/checkout`, `/api/billing/authorize`, `/api/billing/verify`, and `/api/billing/webhook`. The browser/mobile app never receives Flutterwave OAuth credentials or Firebase Admin secrets.


## Required server-side Vercel environment variables

- `FLW_CLIENT_ID` — v4 OAuth Client ID.
- `FLW_CLIENT_SECRET` — v4 OAuth Client Secret (server-only).
- `FLW_ENCRYPTION_KEY` — v4 AES-256-GCM encryption key from the matching environment. This is exposed only for browser-side field encryption, not API authentication.
- `FLW_ENVIRONMENT` — `sandbox` or `production`; defaults to sandbox.
- `FLW_WEBHOOK_HASH` — the Flutterwave webhook verification hash configured in Flutterwave dashboard.
- `FIREBASE_SERVICE_ACCOUNT` — Firebase Admin service-account JSON as a single-line JSON environment value (or base64-encoded JSON). Never use a `VITE_` prefix.
- `APP_ORIGIN` — canonical HTTPS Pothub origin, e.g. `https://pothub-self.vercel.app`.
- `VITE_FIREBASE_PROJECT_ID` or `FIREBASE_PROJECT_ID` — Firebase project ID (usually already configured for the client).
- `PREMIUM_WEEKLY_AMOUNT` — optional, defaults to `2`.
- `PREMIUM_MONTHLY_AMOUNT` — optional, defaults to `5`.
- `PREMIUM_CURRENCY` — optional, defaults to `USD`.



## Flutterwave webhook

Set the webhook URL to `https://pothub-self.vercel.app/api/billing/webhook` and configure its verification hash to match `FLW_WEBHOOK_HASH`. Webhook payloads are only triggers; Pothub independently retrieves the v4 charge and verifies its reference, successful status, amount, and currency before activating Premium.


## Deploy checklist

1. Add the environment values above to the Vercel project for all deployment environments that should offer payments.
2. Redeploy after changing environment variables.
3. In Flutterwave, use matching test/live keys and currency.
4. Sign in with a verified Google account and open Premium. The Upgrade button should enable only when the server reports configured billing.
5. Complete a v4 sandbox card payment, including redirect, PIN, OTP and AVS challenge paths where available; confirm the server retrieves the v4 charge and Premium activates only after status/amount/currency/reference verification. Confirm no recurring payment plan is created.

---

<!-- source: VERCEL-ENVIRONMENT-VARIABLES-0.16.6.md -->
## PotHub Vercel environment variables — 0.16.6

Set variables only for the feature you use. Never prefix server secrets with `VITE_`.

## Browser Firebase config (required for Firebase auth)
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

Optional browser settings:
- `VITE_FIREBASE_MEASUREMENT_ID` (analytics)
- `VITE_FIREBASE_VAPID_KEY` (web push notifications)
- `VITE_SITE_ORIGIN` (public site origin)
- `VITE_API_URL` (use only when the app is configured to call a separately hosted API)

## Server-side Firebase / auth
- `FIREBASE_SERVICE_ACCOUNT` **or** `FIREBASE_SERVICE_ACCOUNT_JSON` (Firebase Admin service-account JSON; can be base64 JSON where the handler supports it)
- `FIREBASE_PROJECT_ID` (optional fallback if service-account project ID is not detected)
- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `GITHUB_CALLBACK_URL` (optional callback override; verify it matches the GitHub OAuth app and deployed callback)
- `APP_ORIGIN` (HTTPS origin; billing checkout redirect and application origin)
- `SITE_VERIFY_SECRET` (recommended dedicated site-verification HMAC secret; existing fallback may use GitHub OAuth secret)
- `EXTRA_ORIGINS` (optional additional CORS origins)
- `BACKGROUND_JOB_ENCRYPTION_KEY` (required only when encrypted background-agent job storage is used)

## Flutterwave v4 billing
Use only v4 OAuth credentials and the matching v4 environment. Do not configure or expose a v3 secret key for this integration.
- `PREMIUM_CURRENCY` (defaults to USD)
- `PREMIUM_MONTHLY_AMOUNT` (defaults to 7.99)
- `PREMIUM_YEARLY_AMOUNT` (defaults to 70)

**Do not set V4 variables yet.** The V4 migration is blocked pending official-doc verification. Existing V3 checkout still expects V3 values.

## Forge (only if enabling server-side Forge worker features)
- `POTHUB_FORGE_REPOSITORY`
- `POTHUB_FORGE_BRANCH`
- `POTHUB_FORGE_GITHUB_TOKEN`
- `GOOGLE_APPLICATION_CREDENTIALS` (optional, depending on deployment credential arrangement)
- `SITE_ORIGIN` (used by related backend configuration)

## Local/device connections (not Vercel variables)
- GitHub account/token is connected in Codelab and stored on the user's device.
- Vercel PAT is entered and verified on the Vercel Backend page; stored on the device.
- AI-provider keys are added in AI Providers and stored in device/browser vault.
- Website URLs, verification and crawl consent are configured locally in Configured Websites.

## Deployable API function count
There are **8 deployable API entry points** (excluding `api/_lib` and test files): agent, billing, forge, forge/run, forge/runs, github/oauth, sites and vercel. `vercel.json` has no explicit function mapping or route array; the API endpoints use Vercel's file-based routing, and its SPA rewrite excludes `/api/`. Your Vercel plan/account is not accessible here, so the function count could not be checked against your account's current quota.

---

<!-- source: MONYGIST-CLOUD-AGENT-SETUP.md -->
## MonyGist Cloud Agent setup

MonyGist cloud coding and repair tasks use **GitHub Actions hosted runners**. A separate VPS or self-hosted runner is not required for this workflow.

For the current integrated setup, configuration, project-type checks, artifacts, polling, cancellation, retry, and permissions, read:

- `CLOUD-AGENT-GITHUB-FLOW-0.16.10.md`
- `.github/workflows/monygist-agent.yml`
- `scripts/monygist-agent.mjs`

Configure each target repository in **Deployments → GitHub → MonyGist Cloud Agent**. MonyGist installs the managed workflow/script when missing and saves provider/model variables plus an encrypted API-key secret. Existing conflicting worker files are not overwritten.

Codelab `remote <command>` also uses a separate GitHub Actions workflow for one-shot commands on committed repository state. The optional persistent Codelab remote-shell feature is separate and still requires its own runner service only if explicitly started.

---

<!-- source: PERSISTENT-SANDBOX-SETUP-0.16.9.md -->
## Persistent sandbox deployment setup

## Runner host (separate from Vercel/API)
1. Build the runtime images documented in `sandbox/runner/README.md`.
2. Deploy `sandbox/runner` on a dedicated VM with Docker Engine. Do not mount the Docker socket into the main API service.
3. Set `ENGINE_RUNNER_TOKEN` to a long random value and `RUNNER_SESSION_TTL_MS` (default 30 minutes, allowed 5–60 minutes).
4. Restrict runner ingress to the API server. Runner container commands use `NetworkMode: none`; only the dependency-install stages of the one-shot validation runner can use bridge networking.
5. Configure Vercel server-only variables: `ENGINE_RUNNER_URL` (HTTPS runner origin) and `ENGINE_RUNNER_TOKEN` (same secret). Do not use `VITE_` names. Redeploy.

## Codelab
- Sign in and use Codelab with a GitHub repository selected.
- Click **Start remote**. The current text workspace is packed into a sanitized ZIP; `.env`, credential filenames, key files and vendor/build directories are excluded by the runner.
- Node dependencies are prepared through a bounded network-enabled install container with lifecycle scripts disabled; Flutter packages are fetched into a workspace cache. The actual command session stays network-disabled.
- Commands are entered with `remote` prefix, e.g. `remote npm test`, `remote npm run build`, `remote python -m pytest`, `remote flutter analyze`. Quick buttons are available for Node tests/build.
- **Close remote** removes the container and temporary workspace. Sessions auto-expire after TTL.

## Limits
- Project ZIP: 6 MB compressed; expanded 30 MB; 1,500 files; 5 MB per file.
- Command: 4,000 characters, 90-second hard timeout; output streamed over SSE.
- Session container: 1 GB RAM, 1 CPU, 192 PIDs; no network; capabilities dropped; root filesystem read-only; temporary writable `/tmp` and `/home/runner`.
- Runner capacity: 8 sessions; expiry cleanup runs every minute.
- Pro entitlement is required by the API. No subscription or billing logic was changed.

## Optional JavaScript crawling
Configure the research API server with `CRAWL_BROWSERLESS_URL` (HTTPS HTML endpoint compatible with the Browserless `/content` interface) and `CRAWL_BROWSERLESS_TOKEN`. The crawler only attempts rendering when static HTML fetch fails or yields very short HTML and time remains in its shared crawl budget. Browser-rendering service egress must be firewall-restricted to public web targets; the renderer can otherwise follow redirects or page scripts toward private addresses.

---

<!-- source: FORGE_FREE_COMPUTE.md -->
## Pothub Forge — no-paid-hosting pilot

Forge is part of Pothub. The included `Pothub Forge Free Worker` workflow is a **manual, GitHub-hosted CI pilot** for validating public GitHub repositories. It does not require Railway, a VPS, Docker on your phone, or a self-hosted server.


## Run from a phone
1. Push this repository to GitHub.
2. Open the repository on GitHub mobile/web.
3. Open **Actions** → **Pothub Forge Free Worker** → **Run workflow**.
4. Enter a public GitHub repository HTTPS URL; optionally specify a branch/tag/commit; select `auto` or an engine.
5. Review the workflow run result and logs.


## Cost boundary
This uses GitHub-hosted Actions runners. Public-repository standard hosted runner usage is generally free under GitHub's current policy, but GitHub policies/limits can change and availability is not guaranteed. This workflow is not a promise of unlimited free compute. It is deliberately manual to avoid surprise usage. Do not enable automatic dispatch or concurrency increases without budget controls.


## Security boundary
- Only public repository URLs are accepted by the workflow input validation.
- Workflow permissions are read-only (`contents: read`).
- Checkout credentials are not persisted (`persist-credentials: false`).
- The workflow is manual (`workflow_dispatch`) and has a 15-minute job limit.
- Build/test commands execute untrusted repository code on an ephemeral hosted worker. Do not add secrets, write permissions, deployment credentials, or privileged actions to this job.
- This workflow validates public GitHub repositories only. It is not yet an app-integrated arbitrary ZIP upload execution API. That requires a separately reviewed secure dispatch/storage design and abuse controls.


## Supported initial checks
Node/npm, Python compile/tests, Go tests, and Rust tests. Flutter/Android and Docker-in-Docker are not enabled in this free worker because they can consume significant minutes and have additional execution/security requirements.

## Backend dispatch (optional app integration)
The `api/forge.js` endpoint dispatches this workflow from Pothub backend after Firebase ID-token verification, allowlist verification, per-user throttling, and a GitHub public-repository check. Configure these server-only Vercel variables:
- `POTHUB_FORGE_REPOSITORY`: owner/name of the public Pothub repo containing the workflow
- `POTHUB_FORGE_BRANCH`: branch containing the workflow (default `main`)
- `POTHUB_FORGE_GITHUB_TOKEN`: fine-grained GitHub token restricted to that repo with Actions: write and Metadata: read
- `POTHUB_ALLOWED_EMAILS`: verified email allowlist used by the endpoint

Call `POST /api/forge` with Firebase bearer auth and JSON `{ "repositoryUrl": "https://github.com/owner/repo", "ref": "main", "projectType": "auto" }`. It returns `202 queued` after GitHub accepts dispatch. This API does not yet stream/poll run results into the chat UI. Keep the token secret, set a low token expiry, and never expose it in Vite/client env.


## MonyGist 0.16.4 Android/web build worker

The existing `POTHUB_FORGE_REPOSITORY`, `POTHUB_FORGE_BRANCH`, `POTHUB_FORGE_GITHUB_TOKEN` and allowlist variables keep their original names. The Forge dispatch endpoint now accepts public repos and private repos readable by its configured token. For private source checkout, set the worker repository's GitHub Actions secret `POTHUB_FORGE_GITHUB_TOKEN` to a token with Contents: read for source repos.

Chat build requests and App Builder preferences pass framework/output, native capability checkboxes and quality options into the `pothub-forge-free-worker.yml` workflow. GitHub Actions artifacts expire after 7 days; MonyGist links users to the run. The worker performs Android APK/AAB and web builds, native API/sign-in audit, selected Capacitor plugin/permission setup, and optional test/lint/audit/signing checks. Capacitor helper integration remains app-specific and Firebase/Google sign-in or push credentials cannot be fabricated by the worker.

---

<!-- source: FORGE_ANDROID_WEB_BUILDS.md -->
## Pothub Forge Android and Web builds

Forge build dispatch is Premium-gated server-side using verified Firebase ID-token custom claims (`premium`, `pothubPro`, `plan=pro`, or `pothubPlan=pro`) with the `pothubProUntil` expiry checked when present. A UI paywall is informational; the endpoint is authoritative.


## Outputs
- Web: installs project dependencies, runs available test/typecheck/lint scripts and production build, then archives common static output directories (`dist`, `build`, `out`). Server-rendered web frameworks that don't export static output are not supported as deployable web artifacts yet.
- Flutter: `flutter pub get`, `flutter analyze`, `flutter test`, debug APK, optional release APK and AAB.
- Native Android/React Native/Capacitor with Android Gradle project: Gradle tests and debug APK; release APK/AAB are attempted and retained when successful.
- APK is the installable test package. Release APK/AAB signing is not provided by Forge because it does not store user signing credentials. Release output is unsigned unless the project's own build configuration signs it, and Play Store upload requires a properly signed AAB.

## Dispatch setup
The backend API `api/forge.js` requires `POTHUB_FORGE_REPOSITORY`, `POTHUB_FORGE_BRANCH`, and `POTHUB_FORGE_GITHUB_TOKEN`. The backend dispatch token must have Actions workflow-dispatch write permission on the worker repository and source-repository read permission for any private repository build. The worker repository must also have a `POTHUB_FORGE_GITHUB_TOKEN` GitHub Actions secret with read access to private source repositories; public builds can use the default checkout token. The workflow lives at `.github/workflows/pothub-forge-free-worker.yml`.

Public repositories and private repositories readable by the configured Forge token are accepted. Build artifacts are uploaded to GitHub Actions with 7-day retention; direct artifact download inside MonyGist is not implemented, so users open the run page and download the artifact there. The runner is an ephemeral GitHub-hosted worker and jobs are globally serialized to reduce collisions.


## Safety notes
Build workflows execute project build scripts from public repositories on ephemeral hosted workers. Do not provide signing keys, deployment secrets, or other sensitive environment variables to these jobs. GitHub hosted runners are not a dedicated hostile-code sandbox; untrusted project scripts can consume the job's available compute until timeout. Dispatch rate limiting in the serverless API is best-effort per warm instance, not a durable global quota.


## MonyGist 0.16.4 build preferences

Build requests can be started from Chat after tagging a GitHub repo with `@`, or from App Builder. The cloud workflow runs on GitHub Actions, and its step timeline, logs, APK/AAB artifacts, and failure analysis are available in Deployments. Public repositories are supported; private repositories require the existing Forge token to have source read access and the worker repository's `POTHUB_FORGE_GITHUB_TOKEN` secret to be set with Contents: read access to those source repos. Existing `POTHUB_` variable names are preserved.

Build preference checkboxes include test/lint, debug/release APK, Node dependency audit, symbol/mapping collection, and use of the project's existing release signing configuration. Capacitor feature selections install compatible plugins, add manifest permissions, and generate `monygist-native-capabilities.ts` helper functions. This does not automatically create app-specific screens, privacy/consent UX, Firebase push configuration, or secure release-signing setup; review and wire the helpers in the app before store release.

Artifacts are retained for 7 days. Free users can download ZIP repair bundles for manual upload. Pro users can request verified automated GitHub commit workflows.

---

<!-- source: server/DURABLE_WORKER_SETUP.md -->
## Pothub durable background worker

Background requests now enter Firestore as `queued` jobs. The API encrypts the provider request payload with AES-256-GCM before persisting it; the provider key is never stored in plaintext. The separate worker claims jobs transactionally, renews its lease, saves streamed output every two seconds, and can reclaim jobs after a worker process crashes or its lease expires. Results are retained for up to 30 days; individual jobs have a seven-day processing deadline.


## Required server environment

- `BACKGROUND_JOB_ENCRYPTION_KEY`: a dedicated 32-byte key encoded as base64 or 64 hex characters. Generate with `openssl rand -hex 32`. Keep it stable across all API and worker instances. Losing/rotating it without re-encrypting queued payloads makes queued jobs undecryptable.
- Existing Firebase Admin credentials / application-default credentials with Firestore read-write access.

## Worker deployment

Run a long-lived API + worker process on a persistent host, not as a Vercel request handler. `npm start` launches both in one process; alternatively run separate API and worker processes:


```sh
cd server
npm install
npm start
```

Deploy the worker on a process host with a restart policy (e.g. container worker, VM, or managed background service). It may share the same Firestore database with the API. Keep at least one worker running. API deployments can remain serverless; job execution is decoupled.

## Firestore usage

- Job start: reads user's active jobs and queue depth, then writes the encrypted job record.
- Worker: query for queued jobs, transactionally claims a job, heartbeat writes lease/status metadata, and streamed result writes approximately every two seconds.
- Status polling: one document read per poll; the app's polling cadence is currently unchanged.
- Completion: job status/result is saved; encrypted provider payload is cleared.

Configure Firestore TTL on `expiresAt` for the `jobs` collection to expire job records after their 30-day retention window. TTL deletion is asynchronous and is not an exact-time guarantee.


## Remote notifications

Remote completion notifications are wired for web/PWA and Android native builds using Firebase Cloud Messaging. Users opt in from Settings while signed in; the API stores tokens per account and the worker sends a notification when a durable job finishes. Invalid tokens are removed automatically. Turning notifications off unregisters the stored token.

Web/PWA requires `VITE_FIREBASE_VAPID_KEY` from Firebase Console → Project Settings → Cloud Messaging → Web Push certificates, plus the Firebase Admin service account credentials used by Firestore. Android requires `npm install` and `npx cap sync android` to install the Push Notifications plugin, followed by an APK rebuild. Closed-app push must be tested on the deployed configuration before claiming it verified.


## Engineering-agent background mode

Requests explicitly invoking the engineering agent (plan → implement → review) are sent to the durable worker when the server job service is available and no project ZIP is attached. The worker runs all three passes and persists only the reviewed final result; intermediate passes are not exposed in the chat status endpoint. Requests with project ZIPs remain on-device because ZIP inspection, patch bundling, and sandbox validation still require the app's local workflow.

---

<!-- source: sandbox/runner/MOBILE_DEPLOY.md -->
## Phone-only sandbox deployment

This project can be deployed and updated from GitHub's mobile web/app UI. The actual runner needs a dedicated Linux Docker host; a phone cannot provide the Docker daemon, and common serverless platforms do not expose a privileged Docker socket.

## One-time host requirements
- Dedicated Ubuntu 24.04 VPS with SSH access and non-interactive `sudo` permission for the deployment user. The deployment workflow installs Docker Engine automatically when missing and enables it.
- DNS A/AAAA record for the runner domain pointed at the VPS.
- Host firewall permits inbound 80/443 only (SSH restricted to your IP where practical).
- Docker socket remains on the dedicated runner host. The runner container is a trusted controller and Docker socket access is host-root equivalent.

## GitHub Actions setup (phone)
Open the repository on GitHub mobile/browser → **Settings → Secrets and variables → Actions → New repository secret** and add:

- `SANDBOX_HOST`: VPS public IP or hostname
- `SANDBOX_USER`: SSH deployment user (avoid root; user must administer Docker)
- `SANDBOX_SSH_KEY`: private key used for deployment
- `SANDBOX_KNOWN_HOSTS`: verified SSH host-key line(s) from the VPS, not an unverified `ssh-keyscan` output
- `SANDBOX_DOMAIN`: runner DNS name, e.g. `sandbox.example.com`
- `ENGINE_RUNNER_TOKEN`: long random bearer secret (use a password generator; never reuse API keys)
- `GHCR_PULL_TOKEN`: GitHub PAT with `read:packages` permission to pull this repository's container packages
- `GHCR_USERNAME`: GitHub username that owns the PAT


## Automatic deployment
1. Commit/push the runner source to `main` or `master`.
2. **Publish Pothub sandbox images** builds and pushes the runner and Node engine to GitHub Container Registry (GHCR).
3. **Deploy Pothub sandbox runner** automatically deploys over SSH only when all deployment secrets above exist. It installs Compose files, logs into GHCR, pulls the published images, and starts the runner + Caddy HTTPS proxy.
4. Caddy obtains and renews HTTPS certificates automatically. DNS and ports 80/443 must be correct first.
5. In Vercel project → Settings → Environment Variables, set server-only values:
   - `ENGINE_RUNNER_URL=https://<SANDBOX_DOMAIN>`
   - `ENGINE_RUNNER_TOKEN` = the same secret value as the runner token
6. Redeploy Vercel. Use the app's sandbox test and check `https://<SANDBOX_DOMAIN>/health` (health endpoint reports Docker availability; do not expose the runner on port 8788).

## Flutter/Android checks
The Android/Flutter engine is intentionally not built on every push because it is large and slow. In GitHub Actions, manually run **Publish Pothub sandbox images** and set `build_flutter=true`. The deploy runner then references that optional image for Flutter project checks.

## Security and cost
- The runner is not suitable for shared multi-tenant deployment without additional host isolation, monitoring, and hardened policies. Docker socket access can grant host-root control.
- Builds are resource-limited, and project build containers are network-isolated. Dependency-fetch stages need internet access and must be further restricted by the host firewall.
- This workflow does not provision a VPS or DNS for free. The host, domain, SSH access, and secrets are required before the runner can be deployed.
- If deployment secrets are missing, workflows still run CI and publish images; runner deployment is skipped with a summary message.


---

## Job alerts for background GitHub jobs (Pro)

Cloud repair and Codelab remote commands already run on GitHub Actions and keep going when the app is closed. Job alerts add a notification when they finish.

1. Vercel environment: `FIREBASE_SERVICE_ACCOUNT` must be set (it is also what sends the push). Optionally set `JOB_NOTIFY_SECRET` (random string, 16+ characters); if unset, the signing key is derived from the service account.
2. In the app: Deployments → GitHub → select a repository → MonyGist Cloud Agent → **Job alerts → Turn on**. This asks for notification permission, upgrades the repository's `monygist-agent.yml` (and `monygist-codelab-command.yml` if it is ours) with a final "Notify Pothub" step, and stores a signed token as the write-only Actions secret `POTHUB_NOTIFY_TOKEN` plus the variable `POTHUB_NOTIFY_URL`.
3. When a job ends (success, failure or cancelled) the workflow posts to `/api/agent/job-done`; the backend verifies the token and sends an FCM push to every device the account enabled. Tapping it opens Deployments.

Notes: the token is valid for 180 days (turn alerts off and on to renew) and can only send "job finished" pushes for that one repository. Only a Pro account can create it. Device push tokens are registered through `/api/agent/push-register`, so this also works on a Vercel-only deployment (no separate API server). When push is not available the app still shows a local notification if it is open in the background.


---

## Android release signing (remote, no repository secrets)

The release key lives only on the MonyGist API server (`server/`, the host behind `VITE_API_URL`). It is not in any repository and not in Vercel: signing needs Java and Android build-tools, which Vercel functions do not have.

How a build is signed:

1. The app asks the server for a ticket (`POST /api/android/ticket`) for the repository being built. The ticket lasts 30 minutes and works for that repository only.
2. The GitHub Actions job builds with a throw-away key.
3. The job uploads each finished APK/AAB to `/api/android/sign` with the ticket and GitHub's OIDC identity token. The server checks both, re-signs with the release key (APK: zipalign + apksigner v1/v2/v3; AAB: jarsigner), verifies the result and sends it back. The job uploads the signed files as the build artifact.

Server setup (`server/.env`, see `.env.example`):

- Host tools: JDK 17+, Android build-tools (`zipalign`, `apksigner`; set `ANDROID_BUILD_TOOLS_DIR` if they are not on PATH) and `zip`.
- `ANDROID_KEYSTORE_BASE64` — `base64 -w0 release.jks` (Linux) or `base64 -i release.jks | tr -d '\n'` (macOS)
- `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, optional `ANDROID_KEY_PASSWORD`
- Who may get builds signed (nobody until set): `ANDROID_SIGNING_ALLOWED_EMAILS` (verified account e-mails, comma separated) or `ANDROID_SIGNING_OPEN=true` for any verified account. With the open setting, every user's APK carries your signature.

If signing is unavailable (server not configured, account not allowed), the app still starts the build and says so; it then uses the repository's own `ANDROID_KEYSTORE_*` secrets if present, or a temporary test key.
