# Deployment freshness fix — 0.16.8


## What was corrected

The prior build ID used only `VERCEL_GIT_COMMIT_SHA` when available. Re-deploying the same commit could therefore leave the browser's update detector with the same identifier. The new ID includes the commit prefix (or `nogit`) and a build timestamp, so every build creates a fresh `/version.json` and service-worker cache namespace.

Service-worker registration is now centralized in `src/main.tsx`, with `updateViaCache: 'none'` and a registration update request. The duplicate registration in `src/platform/index.ts` is removed. The About page has a manual **Check for deployed updates** action and shows the build ID.

## Verify in Vercel after committing this release

1. Confirm the Vercel project's **Root Directory** is the repository root (the folder containing `package.json` and `vercel.json`).
2. Confirm the Production Branch matches the branch receiving this release.
3. Commit and push the complete 0.16.8 source ZIP contents to the intended Git repository. The working folder used to prepare this ZIP has no Git remote, so it cannot push or confirm the source commit itself.
4. Trigger a fresh Production deployment, not a Preview deployment.
5. Open `https://<your-domain>/version.json` and confirm the `id` changes for each deployment.
6. Open About in MonyGist and select **Check for deployed updates**. The page should reload only when the server reports a different build ID.
7. If the deployment still shows the old code, inspect the deployment's commit SHA and build logs. This release ZIP cannot determine which Git commit Vercel deployed without access to the linked repository/deployment.

No claim of a successful Vercel deployment is made by this source patch.
