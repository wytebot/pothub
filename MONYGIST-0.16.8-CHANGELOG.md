# MonyGist 0.16.8

- Fix deployment freshness detection: every build now has a unique deployment ID, including rebuilds of the same commit and deployments without Git metadata.
- Improve update checking: check on app startup and visibility, poll every 2 minutes, and provide a manual update check in About.
- Centralize web service-worker registration and remove duplicate registration from platform initialization.
- Restrict web service-worker registration to production web deployments.
- Refresh PWA app icons to a monochrome black/white design matching the app's dark monochrome palette.
- Bump app version to 0.16.8.
