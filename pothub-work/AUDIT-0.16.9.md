# 0.16.9 audit notes

Added persistent runner session routes and Codelab UI wiring. This provides real shell execution in a dedicated network-disabled container when the runner is deployed and configured. It does not claim the service is active in production by default. Flutterwave billing was deliberately left unchanged.

Validation planned: Node syntax checks, native-dialog/import guards, focused crawler/search tests, and TypeScript syntax-only transpilation. Full build/typecheck is dependency-blocked in this environment; no live Docker runner or Android/browser integration can be exercised here.

## Additional 0.16.9 wiring
- Tool-agent workspace includes explicit delete tool; reviewed project ZIP applies delete directives. Patch-only output includes `POTHUB-DELETIONS.md`.
- Runner session sync endpoint updates the workspace while retaining Node/pub caches; Codelab exposes Sync remote.
- JS-render fallback is optional and uses server-only Browserless-compatible endpoint/token. PDF extraction is not implemented in this release.
