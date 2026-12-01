# 0.16.40 — App Builder silent failure + Developer Tools fixes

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
