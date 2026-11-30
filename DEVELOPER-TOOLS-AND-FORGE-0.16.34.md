# MonyGist 0.16.34 — Developer Tools, terminal engines, and Forge free builds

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
