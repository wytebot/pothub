# MonyGist 0.16.20 — Native Android UX and repository ingestion

- Capacitor Android startup now applies monochrome status-bar styling, explicitly disables status-bar overlay, and measures the visible viewport with `visualViewport` to better fit fullscreen/keyboard/orientation changes.
- Native root/body viewport is constrained to the actual device viewport, disables browser overscroll bounce, and uses 16px input sizing to prevent Android WebView zoom.
- Google authentication on Android continues to use the native Firebase Authentication account picker (no Google redirect/popup flow).
- GitHub login is OAuth with GitHub and cannot offer a Google-style native account picker. A native deep-link callback requires server OAuth callback configuration plus Android App Links/custom scheme setup; this patch does not fake that or bypass OAuth security. The existing OAuth flow remains unchanged.
- Repository context is now emitted as smaller ~900KB text attachment parts and GitHub reads use concurrency 8 rather than 16, reducing giant attachment handling and network burst/rate-limit risk. The agent workflow already sends oversized text sources to provider in overlapping chunks, reads all chunks, and consolidates their evidence; this remains enabled for both chat and repository analysis.
- Downloads on Android continue to use Filesystem cache + native Share sheet, not browser download links.

## Verification

- `node scripts/check-native-dialogs.mjs`: run separately for the native popup guard.
- Full npm tests/typecheck/build require dependency installation; no `node_modules` is included and dependency installation was not verified in this environment.
