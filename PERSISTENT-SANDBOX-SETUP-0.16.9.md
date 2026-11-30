# Persistent sandbox deployment setup

## Runner host (separate from Vercel/API)
1. Build the runtime images documented in `sandbox/runner/README.md`.
2. Deploy `sandbox/runner` on a dedicated VM with Docker Engine. Do not mount the Docker socket into the main API service.
3. Set `ENGINE_RUNNER_TOKEN` to a long random value and `RUNNER_SESSION_TTL_MS` (default 30 minutes, allowed 5–60 minutes).
4. Restrict runner ingress to the API server. Runner container commands use `NetworkMode: none`; only the dependency-install stages of the one-shot validation runner can use bridge networking.
5. Configure Vercel server-only variables: `ENGINE_RUNNER_URL` (HTTPS runner origin) and `ENGINE_RUNNER_TOKEN` (same secret). Do not use `VITE_` names. Redeploy.

## Codelab
- Sign in and use Codelab with a GitHub repository selected.
- Click **Start remote**. The current text workspace is packed into a sanitized ZIP; `.env`, credential filenames, key files and vendor/build directories are excluded by the runner.
- Node dependencies are prepared through a bounded network-enabled install container with lifecycle scripts disabled; Flutter packages are fetched into a workspace cache. The actual command session stays network-disabled.
- Commands are entered with `remote` prefix, e.g. `remote npm test`, `remote npm run build`, `remote python -m pytest`, `remote flutter analyze`. Quick buttons are available for Node tests/build.
- **Close remote** removes the container and temporary workspace. Sessions auto-expire after TTL.

## Limits
- Project ZIP: 6 MB compressed; expanded 30 MB; 1,500 files; 5 MB per file.
- Command: 4,000 characters, 90-second hard timeout; output streamed over SSE.
- Session container: 1 GB RAM, 1 CPU, 192 PIDs; no network; capabilities dropped; root filesystem read-only; temporary writable `/tmp` and `/home/runner`.
- Runner capacity: 8 sessions; expiry cleanup runs every minute.
- Pro entitlement is required by the API. No subscription or billing logic was changed.

## Optional JavaScript crawling
Configure the research API server with `CRAWL_BROWSERLESS_URL` (HTTPS HTML endpoint compatible with the Browserless `/content` interface) and `CRAWL_BROWSERLESS_TOKEN`. The crawler only attempts rendering when static HTML fetch fails or yields very short HTML and time remains in its shared crawl budget. Browser-rendering service egress must be firewall-restricted to public web targets; the renderer can otherwise follow redirects or page scripts toward private addresses.
