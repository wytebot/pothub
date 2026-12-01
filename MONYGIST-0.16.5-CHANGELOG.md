# PotHub 0.16.5 — navigation and Vercel PAT cleanup

- Added a dedicated Vercel Backend route in the main navigation.
- Renamed GitHub Backend navigation to GitHub Environments.
- Made the More-menu preference storage failure-safe.
- Removed Vercel OAuth UI, token refresh/revoke flow and Vercel OAuth API handler; Vercel now connects with a personal access token verified by listing projects.
- Added a dedicated Vercel Backend token verify/disconnect screen. Android stores the PAT through the existing secure-storage bridge; browser stores it in local storage.
- Added Phase 0 static audit findings and documented execution constraints.

**Validation:** raw-import check passed. Dependency installation, typecheck, build and tests could not be run because registry DNS is unavailable in the execution environment. Flutterwave V4 migration is not included because official documentation could not be fetched for verification.
