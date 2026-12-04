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


## App Builder — Build Pipeline History refresh (2026-12-04)

- Replaced the former expanded Build History list with compact, selectable Build Pipeline History cards.
- Added a focused build detail view with repository, branch, GitHub run ID, actual output/build type parsed from the workflow run title, timestamps, and elapsed duration from GitHub's `run_started_at` / `updated_at` fields.
- Added real GitHub Actions job/step execution statuses, compiled artifact metadata, per-artifact APK/AAB download, cloud build console logs, copy/download log actions, and links to the GitHub run and releases page.
- Kept the existing GitHub Actions + Capacitor workflow and the existing repository/token access path; no separate build provider or mock pipeline was introduced.
- Added build presentation regression tests for target/type parsing, status labels, and duration calculation.

Verification:
- Native-dialog guard: passed.
- Raw-import path check: passed.
- Changed TypeScript/TSX files: TypeScript transpile/syntax check passed.
- Build presentation regression assertions: passed.
- Full TypeScript typecheck, Vite production build, and Vitest suite could not be completed because dependencies were unavailable; `npm install` timed out and required packages (`@types/node`, `vite/client`, `firebase-admin`, Vitest) were absent. Do not treat this ZIP as a fully production-build-certified release until CI runs `npm ci`, `npm test`, and `npm run build`.
