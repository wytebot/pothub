# Flutterwave V4 migration blocker

The requested V4 billing migration is not performed in this package. The task requires consulting Flutterwave's current official V4 documentation first. This work environment did not provide an external web retrieval tool, and package/network installation timed out. Migrating based on guessed endpoint shapes or undocumented encrypted-payload requirements would risk accepting invalid payments or granting Premium incorrectly.

The current billing handlers remain Flutterwave V3 and still use `FLW_SECRET_KEY` and `FLW_WEBHOOK_HASH`. Do not remove the V3 environment values or deploy a V4 configuration until the official docs have been reviewed and the migration/tests are completed.

Required V4 documentation review before implementation:
- OAuth2 client-credentials flow and token lifetime/refresh rules
- Exact encrypted payment payload structure and encryption requirements for `FLW_ENCRYPTION_KEY`
- V4 checkout/payment creation endpoint and redirect response
- Transaction verification endpoint and response fields
- Webhook signature/hash verification requirements
- Test-mode/production environment differences
