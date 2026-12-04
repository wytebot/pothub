# Source update and verification notes

## Changes made in this revision
- App Builder UI now offers only Capacitor repository builds and HTTPS website-to-Capacitor wrappers; it no longer presents Flutter, React Native, native Gradle, TWA, or web output choices.
- `/api/forge` rejects unsupported framework and output requests instead of silently mapping them to another build type. APK, AAB, and combined APK+AAB are the only accepted outputs.
- App startup shows a neutral workspace-restoration screen while Firebase resolves the session, avoiding a Home-page flash before a saved protected route is restored.
- Pull-to-refresh requires a longer, strongly vertical gesture and remains a full-app reload.
- Billing has been migrated from active Flutterwave v3 endpoints to v4 OAuth, direct-card orchestration, charge retrieval, and v4 webhook verification in both Vercel and the auxiliary server handler.
- Card fields are encrypted in the browser using v4 AES-256-GCM before transmission; raw card details, CVV, PIN, and OTP are not written to Firestore. PIN, OTP, AVS, and redirect authorization responses are wired. No recurring payment plan is created; renewal is manual.
- Existing Firestore Premium entitlements and one-time recovery/transfer records are retained. Billing status remains readable even if payment-provider configuration is temporarily unavailable.
- Vercel/server setup examples now use v4 Client ID, Client Secret, encryption key, environment selector, and webhook hash.

## Verification
- JavaScript syntax checks passed for the `api` handlers.
- TypeScript/TSX syntax transpilation passed for the modified billing UI and auxiliary server billing/router files.
- Native-dialog guard, raw-import check, and the agent workflow tests passed.
- Full TypeScript/Vite build and complete test suite were not run because dependency installation timed out; the Android feature test could not load `firebase-admin` because dependencies were unavailable.
- No Flutterwave sandbox transaction was executed because merchant credentials were not available in this environment.
- No Vercel deployment or physical-device APK/AAB installation test was performed.

## Still requires connected-account / deployment verification
- Configure matching Flutterwave v4 sandbox credentials and test successful, failed, pending, redirect/3DS, PIN, OTP, and AVS paths before production.
- Confirm the Vercel webhook URL and secret hash in the merchant dashboard.
- Verify repository-limit enforcement, all native plugin/permission combinations, signing-key continuity, and all crawler/report paths end-to-end against connected accounts and real builds.
