# Flutterwave v4 findings (checked 2026-11-29)

Official docs confirm: v4 auth is OAuth2 client-credentials (POST https://idp.flutterwave.com/realms/flutterwave/protocol/openid-connect/token); sandbox base https://developersandbox-api.flutterwave.com, production https://f4bexperience.flutterwave.com.

Flutterwave's documented hosted Checkout ("Standard") is still POST https://api.flutterwave.com/v3/payments with the v3 secret key. I found no v4 hosted-checkout endpoint. v4 payments are customer -> payment method -> charge; cards there need encrypted card data handled by your server (PCI scope), so a pure-v4 checkout is not recommended for MonyGist.

Third-party (not official) sources describe: webhook header `flutterwave-signature` = base64(HMAC-SHA256(raw body, secret hash)); verify with GET /charges/{id}. Confirm against the official webhook page before relying on it.

Recommended now: keep v3 hosted checkout, set FLW_SECRET_KEY, FLW_WEBHOOK_HASH, APP_ORIGIN, FIREBASE_SERVICE_ACCOUNT in Vercel, redeploy.
