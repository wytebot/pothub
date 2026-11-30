# MonyGist 0.16.10

- Wired a Cloud Agent configuration panel into the GitHub repository deployment view.
- Configures provider/model GitHub Actions variables and an encrypted `MONYGIST_API_KEY` secret through GitHub APIs.
- Cloud-agent dispatch now checks repo configuration before queuing and provides an actionable setup message.
- Added MonyGist-specific workflow run list, status polling, run details, job steps, logs, cancel and retry controls.
- GitHub job log downloads are decoded from the returned ZIP archive instead of displaying binary ZIP data.
- Repair patch/summary artifacts are uploaded for 14 days.
- Agent job detail/log refresh now polls while active.
- Cloud agent workflow now uses `npm ci` when a lockfile is present, falls back to `npm install` when no lockfile exists, and runs tests/build in CI mode.
- Agent patch bundles now support safe file deletion as well as creation/updates; dependency installation follows npm/pnpm/yarn lockfiles.
- Added project-aware verification for Node, Python, Flutter, Go, Rust, Gradle, Maven and PHP, with corresponding GitHub Actions toolchain setup.
- Flutterwave remains unchanged.
