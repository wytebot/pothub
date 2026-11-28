# PotHub Vercel environment variables — 0.16.6

Set variables only for the feature you use. Never prefix server secrets with `VITE_`.

## Browser Firebase config (required for Firebase auth)
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

Optional browser settings:
- `VITE_FIREBASE_MEASUREMENT_ID` (analytics)
- `VITE_FIREBASE_VAPID_KEY` (web push notifications)
- `VITE_SITE_ORIGIN` (public site origin)
- `VITE_API_URL` (use only when the app is configured to call a separately hosted API)

## Server-side Firebase / auth
- `FIREBASE_SERVICE_ACCOUNT` **or** `FIREBASE_SERVICE_ACCOUNT_JSON` (Firebase Admin service-account JSON; can be base64 JSON where the handler supports it)
- `FIREBASE_PROJECT_ID` (optional fallback if service-account project ID is not detected)
- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `GITHUB_CALLBACK_URL` (optional callback override; verify it matches the GitHub OAuth app and deployed callback)
- `APP_ORIGIN` (HTTPS origin; billing checkout redirect and application origin)
- `SITE_VERIFY_SECRET` (recommended dedicated site-verification HMAC secret; existing fallback may use GitHub OAuth secret)
- `EXTRA_ORIGINS` (optional additional CORS origins)
- `BACKGROUND_JOB_ENCRYPTION_KEY` (required only when encrypted background-agent job storage is used)

## Existing Flutterwave V3 billing — still in use in 0.16.6
- `FLW_SECRET_KEY`
- `FLW_WEBHOOK_HASH`
- `PREMIUM_CURRENCY` (defaults to USD)
- `PREMIUM_MONTHLY_AMOUNT` (defaults to 7.99)
- `PREMIUM_YEARLY_AMOUNT` (defaults to 70)

**Do not set V4 variables yet.** The V4 migration is blocked pending official-doc verification. Existing V3 checkout still expects V3 values.

## Forge (only if enabling server-side Forge worker features)
- `POTHUB_FORGE_REPOSITORY`
- `POTHUB_FORGE_BRANCH`
- `POTHUB_FORGE_GITHUB_TOKEN`
- `GOOGLE_APPLICATION_CREDENTIALS` (optional, depending on deployment credential arrangement)
- `SITE_ORIGIN` (used by related backend configuration)

## Local/device connections (not Vercel variables)
- GitHub account/token is connected in Codelab and stored on the user's device.
- Vercel PAT is entered and verified on the Vercel Backend page; stored on the device.
- AI-provider keys are added in AI Providers and stored in device/browser vault.
- Website URLs, verification and crawl consent are configured locally in Configured Websites.

## Deployable API function count
There are **8 deployable API entry points** (excluding `api/_lib` and test files): agent, billing, forge, forge/run, forge/runs, github/oauth, sites and vercel. `vercel.json` has no explicit function mapping or route array; the API endpoints use Vercel's file-based routing, and its SPA rewrite excludes `/api/`. Your Vercel plan/account is not accessible here, so the function count could not be checked against your account's current quota.
