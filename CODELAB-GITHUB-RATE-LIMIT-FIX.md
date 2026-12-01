# Codelab GitHub request and secondary-rate-limit hardening

- Removed the redundant `/user/repos?per_page=1` counting request. Repository catalog loading starts with one `per_page=100` request and uses GitHub pagination metadata where available.
- Free catalog display remains capped to 10 repos; Premium catalog loading is capped at 10 pages (1,000 entries) and stops as soon as a short page is returned.
- Added shared 350 ms spacing between GitHub API requests, GET-response caching (25 seconds), and in-flight GET deduplication.
- Added clearer secondary-limit / abuse-limit / HTTP 429 handling, honoring `Retry-After` when present and explicitly avoiding automatic retries.
- Manual Refresh invalidates the repository-list cache, then performs a catalog-only refresh; it no longer reruns `/user` validation, re-saves/reconnects the token, or reloads the full workspace state.
- Repository ZIP download now pauses before requesting and gives a rate-limit-specific message when GitHub refuses the download.

## Verification

- Native-dialog guard: PASS
- Raw-import target check: PASS
- Agent workflow tests: PASS
- Forge Android feature tests: BLOCKED because dependencies are not installed (`firebase-admin` unavailable). `npm install` timed out in this environment.
- Production build/typecheck: BLOCKED because `@types/node` and `vite/client` are missing. No dependency-enabled build artifact was generated.
- Vercel config: JSON parses; Vite build command, output directory, headers and SPA rewrite were inspected. `/api/` is excluded from the SPA rewrite.
- Live Vercel check: BLOCKED because outbound DNS/network access is unavailable here; deployment status cannot be confirmed from this environment.
