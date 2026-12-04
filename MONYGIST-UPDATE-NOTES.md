# MonyGist combined update

This full project archive combines the supplied MonyGist source with the following patches:

## GitHub branch and commit reliability
- Refreshes the complete remote branch list before commit preflight.
- Paginates branch discovery (100 per page).
- Normalizes branch names restored from older local workspace state.
- Validates selected branch existence before creating Git objects.
- Reads the branch head and checks for concurrent branch movement before updating the ref.
- Improves diagnostics for missing/invisible branches and likely missing repository Contents permissions.
- Preserves staged changes on preflight failures.

## Build pipeline history
- Reworks build history cards and build details.
- Adds pipeline/job/step detail presentation, log handling and artifact presentation using actual GitHub run data.
- Retains the existing GitHub Actions and Capacitor build pipeline.

## Android SDK setup
- Updates the Android SDK setup workflow and removes reliance on the obsolete `tools` SDK package.
- Keeps the Capacitor-to-Gradle APK workflow and artifact handling.

## Verification notes
- Run `npm install`, `npm test`, `npm run typecheck`, `npm run check:raw-imports`, and `npm run build` in CI before deployment.
- A real GitHub Actions Android build is still required to verify hosted runner behavior and APK artifact production.
- This archive does not contain secrets. Configure the repository's existing required GitHub/Vercel/Firebase secrets as appropriate.
