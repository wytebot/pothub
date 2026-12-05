# MonyGist combined update

This full project archive combines the supplied MonyGist source with the following patches:

## GitHub branch and commit reliability
- Refreshes the complete remote branch list before commit preflight.
- Paginates branch discovery (100 per page).
- Normalizes branch names restored from older local workspace state.
- Validates selected branch existence before creating Git objects.
- Reads the branch head and checks for concurrent branch movement before updating the ref.
- Improves diagnostics for missing/invisible branches and likely missing repository Contents permissions.
- Preserves staged changes on preflight failures.

## Build pipeline history
- Reworks build history cards and build details.
- Adds pipeline/job/step detail presentation, log handling and artifact presentation using actual GitHub run data.
- Retains the existing GitHub Actions and Capacitor build pipeline.

## Android SDK setup
- Updates the Android SDK setup workflow and removes reliance on the obsolete `tools` SDK package.
- Keeps the Capacitor-to-Gradle APK workflow and artifact handling.

## Verification notes
- Run `npm install`, `npm test`, `npm run typecheck`, `npm run check:raw-imports`, and `npm run build` in CI before deployment.
- A real GitHub Actions Android build is still required to verify hosted runner behavior and APK artifact production.
- This archive does not contain secrets. Configure the repository's existing required GitHub/Vercel/Firebase secrets as appropriate.

## Deployment and developer-tools remediation (2026-12-05)

- Android signing generator now creates a password-protected PKCS#12 `.p12` archive locally (RSA 2048/3072/4096; 4096-bit default), with owner/organization/OU/city/state/country fields, alias, validity, password confirmation, PKCS#12 round-trip/key-bag/certificate-signature checks, a native-safe file save, and a keytool verification/JKS conversion recipe. PKCS#12 store and key passwords are intentionally the same; Gradle should read the same secret for both.
- Base64 tools now support optional file input, 25 MB file limits, binary-safe file encoding, binary-safe decoding, and a native-safe decoded-file save. File contents and generated signing material are omitted from history.
- Manual Vercel redeploy protection now checks the account/team-wide Vercel deployment feed and uses a Firestore transaction for a shared 80/24h reservation budget plus per-project 15-minute cooldown. This is not a global Vercel kill switch: external GitHub/Vercel/CLI deployments are counted when visible but cannot be blocked by MonyGist.
- Repository restore-point selection now loads 100 commits per page and can fetch older pages; restore still creates a new commit preserving history. License replacement preserves the existing LICENSE filename casing/path.
- Updated the Codelab source-level test to validate the active Android Termux bridge path rather than an obsolete remote-command UI expectation.

Verification performed in this environment: source TSX transpile/syntax checks passed for DeveloperTools, Codelab and VercelBackend; Node syntax checks passed for the modified API/tests/scripts; 7 Node tests passed (agent workflow static tests and Termux Android sync tests). Full npm dependency installation timed out, so full TypeScript typecheck, Vitest suite, Vite production build and Android Gradle/device verification remain outstanding.

## Concurrent commit recovery and expanded website analysis (2026-12-05)

- Large Codelab commits now upload each chunk's blobs once, then rebuild that chunk's tree and commit against the latest remote branch head. If the branch advances during preparation or GitHub rejects a non-fast-forward ref update, the app safely retries up to four times against the newest head. It never force-pushes, and only marks files committed after the ref update is confirmed (including recovery from a lost successful response). Remaining files stay staged if retries are exhausted.
- Website diagnosis now audits up to 40 unique HTTP(S) links from the verified home page, using HEAD and a small ranged GET fallback, bounded concurrency/time, and safe redirect validation. Definite 4xx destinations are listed as broken; server errors, restricted responses, timeouts, and unsafe redirects are separated so they are not falsely reported as confirmed dead links.
- Adds HTML-derived checks for meta description, mobile viewport, image alt text, H1 count, robots noindex and canonical link tags. The analysis view now includes an inspectable link-by-link report with HTTP status, reason, open link and copy URL actions, plus a technical-check summary.
- The link audit is currently limited to links found on the verified home page (maximum 40 per run); it is not yet a whole-site/deep-crawl audit. Link status is best-effort: authentication walls, rate limits, bot protection and transient network failures are marked restricted/unverified rather than confirmed dead.

Verification for this patch: Node syntax checks passed for the modified API files; direct mocked checks passed for broken/healthy/restricted link classification and technical HTML extraction; TypeScript/TSX transpile syntax checks passed for the modified React/TypeScript files. Full `npm install` timed out in this environment, so the complete TypeScript typecheck, Vitest suite and Vite production build could not be run here.
