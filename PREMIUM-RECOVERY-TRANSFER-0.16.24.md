# Premium recovery / account transfer — 0.16.24

- Active Premium users can generate a single-use account-transfer code.
- Codes are random, displayed once, copyable, and stored server-side as a SHA-256 hash.
- Generating a replacement code invalidates the previous code for that source account.
- Redeeming on another signed-in account is transactionally limited to one claimant.
- The recipient receives the original Premium expiry timestamp (no additional duration); if they already have a later Premium expiry, that later expiry is retained.
- On successful redemption, the source billing record is deactivated and source Premium custom claims are cleared; recipient Premium claims are refreshed.
- Codes are account transfer credentials: users should keep them private and use only on an account they control.
- Added API actions to both Vercel billing endpoint and the Node server: recovery-create and recovery-claim.
- Billing entitlement checks now treat an existing billing-user record as authoritative, so a transferred-away source account cannot continue to receive Premium through stale claims.

Validation: Node syntax check for Vercel billing handler and native-dialog guard passed. Full dependency build/typecheck not run because dependencies are not installed in this workspace.
