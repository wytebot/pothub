# PotHub / MonyGist 0.16.7

## Added
- Vercel deployment verification for committed Pro repairs: deployment matching the commit SHA is watched for READY/ERROR/CANCELED.
- Automatic rollback commit attempt after a matching Vercel deployment fails or is canceled, using saved pre-fix file contents.
- Safe timeout/no-match behavior: never rollback based on an unrelated or unknown deployment.
- Crawler transient retry (one retry on fetch exceptions, HTTP 429 and 5xx) and a four-fetch concurrency cap.
- Unit test for rollback patch generation and crawler transient retry.

## Not complete / blockers
- Flutterwave V4 not migrated: official docs were not reachable because DNS resolution failed. Existing Flutterwave V3 remains.
- Autonomous agent still lacks file/search/patch/command/test/git-diff tool execution loop and configurable step budget.
- Sandbox persistent multi-step shell session and live stdout/stderr streaming remain unimplemented.
- Crawl JS-rendered fallback, PDF text extraction and advanced paywall/blocked/freshness handling remain unimplemented.
- npm install timed out due network; full Vite build/typecheck/Vitest cannot be certified.

## Verification
- Search and crawl tests run via Node 22 type-stripping: 15/15 passed.
- Native dialog guard: PASS.
- Raw-import guard: PASS.
- TS/TSX/JS syntax transpilation with global TypeScript: 163 files, 0 syntax diagnostics.
- Full typecheck: BLOCKED (`vite/client` types missing).
- Full Vitest: BLOCKED (`vitest` missing).
