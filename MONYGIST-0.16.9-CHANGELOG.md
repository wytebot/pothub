# MonyGist 0.16.9

## Persistent isolated sandbox
- API gateway endpoints: `/api/sandbox/create`, `/api/sandbox/exec`, `/api/sandbox/close`.
- Runner sessions use per-user ownership checks, expiry cleanup, 1 GB memory / 1 CPU / 192 PID limits, no network, read-only root with bounded workspace mount, and 90-second shell-command cap.
- Codelab adds remote session control and remote test/build shortcuts. Commands are prefixed `remote`, for example `remote npm test`, `remote npm run build`, `remote flutter analyze`.
- Runner deployment is still an external service and must be configured; the UI reports unavailable when it is not.

Flutterwave intentionally left untouched.

## Tool-using Engineering Agent
- ZIP-attached coding requests now enter a bounded 12-step file-tool loop with list/read/search/write and isolated run commands, followed by review and project validation.
- The agent does not use network tools from the sandbox, blocks common network-shell commands, and reports command status rather than inventing checks.

## JS crawler fallback
- Optional server-side Browserless-compatible rendering fallback is available when normal fetch fails or produces short HTML. Configure `CRAWL_BROWSERLESS_URL` and `CRAWL_BROWSERLESS_TOKEN`. Keep browser service network-isolated from private/internal networks.
- `delete_file` tool and `=== DELETE: path ===` markers are supported; reviewed merged ZIPs apply deletions, patch-only archives include a deletion manifest.
