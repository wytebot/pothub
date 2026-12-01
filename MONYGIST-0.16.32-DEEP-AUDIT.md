# MonyGist 0.16.32 — Deep audit and fixes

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
