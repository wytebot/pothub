# MonyGist 0.16.34

- Add 50 local-first Developer Tools and configured-provider AI helpers with IndexedDB history, privacy redaction, safe HTML preview, and timed regex worker.
- Improve local tool correctness: strict UTF-8 Base64 decode, CSV header validation, shell-safe API request command generation, CSS minifier string preservation, RGB/gradient validation, and timestamp seconds/milliseconds handling.
- Add Android signing PEM helper clarifications and non-CA self-signed certificate usage constraints; it still does not directly export a JKS/PKCS12 keystore.
- Expand workspace search across pages, section keywords, and individual developer tools.
- Add Codelab Termux-style Ubuntu CLI preset, Android SDK provisioning, Flutter/Full toolchain presets, and remote-runner safety/cost notice.
- Fix ForgeBuild free quota type and show successful vs pending/running reserved builds correctly; refresh quota after failed dispatch.
- Fix the Codelab Git tree `mode` type and keep root/nested project copies synchronized.
- Keep Vercel install/build settings with dev dependencies and build through `npm run build`.
