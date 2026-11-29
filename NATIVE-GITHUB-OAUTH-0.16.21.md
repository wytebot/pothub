# Native GitHub OAuth callback — 0.16.21

## Implemented
- Android-native requests pass `native=1` to the OAuth start endpoint.
- Backend signs native-return marker into OAuth state, so callback destination is not user-controlled.
- Native callback routes return to `app.pothubself.vercel://oauth/github`; web sessions still return to Codelab.
- Capacitor Browser opens authorization; App URL listeners handle foreground and cold-start callbacks.
- Callback code is exchanged server-side; token storage continues using Android secure storage.
- Android manifest callback intent filter is added by `npm run android:sync` after Android platform exists.

## Android project setup
If generated Android platform is absent, run once: `npx cap add android`.
Then run: `npm run android:sync`.
The sync script adds the OAuth scheme filter to `android/app/src/main/AndroidManifest.xml`.

## OAuth provider configuration
Keep GitHub OAuth App callback URL on the HTTPS backend route, not the app scheme:
`https://<backend-host>/api/github/oauth/callback`.
The app scheme is `app.pothubself.vercel://oauth/github`.

## Verification caveat
Device testing is still required. GitHub authorization code is one-time and exchanged server-side; never embed the GitHub client secret in the APK.
