# MonyGist 0.16.29

- File-allowance check no longer blocks a send when the quota service is unconfigured/unreachable (e.g. VITE_API_URL points at the website). Real quota-reached, sign-in and server errors still block. Trade-off: while the service is misconfigured, free-tier limits are not enforced.
- Repository reading chunks raised from 12k to 20k characters (per-file piece 10k to 15k) to cut the number of requests and provider rate-limit hits.
- Chat: "Fix these issues" button after a completed repository analysis (uses the saved findings; Pro cloud repair still queues as before).
- Final analysis now ends with an "Analysis complete" explanation: what failed, why, what to change per file.

Checks: TypeScript syntax transpile of Home.tsx and context.ts passes. Full typecheck/build not run (dependencies not installed).

## Flutterwave v4 — not migrated (see BILLING-V4-FINDINGS.md)
