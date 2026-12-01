# MonyGist 0.16.33 — Android Builder expansion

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
