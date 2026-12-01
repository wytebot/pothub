# MonyGist 0.16.29

- File-allowance check no longer blocks a send when the quota service is unconfigured/unreachable (e.g. VITE_API_URL points at the website). Real quota-reached, sign-in and server errors still block. Trade-off: while the service is misconfigured, free-tier limits are not enforced.
- Repository reading chunks raised from 12k to 20k characters (per-file piece 10k to 15k) to cut the number of requests and provider rate-limit hits.
- Chat: "Fix these issues" button after a completed repository analysis (uses the saved findings; Pro cloud repair still queues as before).
- Final analysis now ends with an "Analysis complete" explanation: what failed, why, what to change per file.

Checks: TypeScript syntax transpile of Home.tsx and context.ts passes. Full typecheck/build not run (dependencies not installed).

## Flutterwave v4 — not migrated (see BILLING-V4-FINDINGS.md)

# MonyGist 0.16.30
- Fix button: when the model's JSON file list is missing/cut off, affected files are now read from the "## Affected files" section of the analysis (only paths that exist in the repo tree), so Fix appears without another AI request.
- Local-first reading: a failing test file now also pulls in the source file it tests (and vice versa) before anything is sent to AI.
- Repair panel sized to the visible screen (100dvh) so its footer/Fix button is not pushed off-screen on phones.

# MonyGist 0.16.30 — Codelab / deployment review
- Codelab commit: branch names containing "/" (feature/x, dependabot/…) were URL-encoded as %2F in git ref requests, which GitHub's git-ref endpoints can reject (commit failed on those branches). Now encoded per segment, like the rest of the app.
- Codelab commit: every edited file was written as mode 100644, silently dropping the executable bit on scripts (gradlew, deploy.sh, git hooks), which breaks CI/deploy steps. The existing file mode is now preserved.
- vercel.json: the SPA rewrite no longer catches /assets/*. A missing hashed asset (common right after a deploy, from an old cached page) previously returned index.html with a 1-year "immutable" cache header; it now returns a real 404.
- Checked, no change: build pre-checks (native-dialog guard, ?raw imports) pass; all 152 TS/TSX files parse; all api/scripts JS files pass node --check; the cloud-agent and Codelab-command workflows do not overwrite foreign workflow files.
- Not verified (no dependencies here): full `tsc --noEmit`, vitest. CI's "Web app tests and build" failure (research.test.ts / deliver.ts assertions) is still open.
