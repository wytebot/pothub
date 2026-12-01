# MonyGist / PotHub 0.16.6

## Implemented in this continuation
- Added a main-navigation **Connect everything** checklist with device-local connection checks for GitHub, Vercel, AI provider keys, and verified websites.
- Added a promise-based in-app dialog provider with confirm, prompt, and alert; focus restoration, focus trapping, Escape, cancel and destructive styling. Replaced native alert/confirm/prompt calls across the source tree.
- Added a build/test guard that fails when native browser popup calls are reintroduced.
- Rebuilt GitHub Environments around repository and environment selectors, variables/secrets, filtering, masked variables, modal add/edit/rotate/delete, and bulk `.env` import. Environment secrets use libsodium sealed-box encryption to the GitHub environment public key.
- Improved Vercel Backend with modal variable creation/editing, filtering, value masking for plain values, token clipboard paste, bulk `.env` import, and in-app delete confirmation.
- Extracted and tested `.env` parsing, including malformed line reporting.
- Replaced the unlisted `tweetnacl`/`blakejs` sealed-box implementation with the project's declared `libsodium-wrappers-sumo` dependency and async sealed-box API/tests.
- Added heuristic multi-query search rewrites, result deduplication and relevance ranking.
- Added robots.txt allow/disallow parsing and sitemap URL discovery to the bounded server crawler; every page fetch continues to pass public-address and redirect validation.
- Extended isolated runner checks to include optional TypeScript typecheck and raw-import checks in addition to build/test.
- Added spacing/radius/elevation tokens, system light-mode surface tokens, and 44px navigation/action targets.
- Version bumped to 0.16.6.

## Verification caveats
- npm install timed out while resolving dependencies. There is no installed `node_modules`, so Vite build, project typecheck and Vitest are blocked.
- TypeScript parser checks passed for all `src`, `server/src` and `sandbox/runner/src` TypeScript/TSX files.
- Native-dialog guard passed.
- Flutterwave V4 migration was not implemented because the environment had no accessible official documentation/web retrieval. The existing V3 integration is still present and must not be described as V4.
- OAuth, Firebase, Vercel, GitHub APIs, sandbox Docker isolation/streaming, Android runtime and production deployment were not live-verified.
