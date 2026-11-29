# MonyGist 0.16.11

Environment editing

- Vercel Backend: fixed the TS2339 build error (`value` missing from `VcEnvVariable`). Plain variables now load their values, so they can be viewed and edited in place.
- Vercel Backend: editing targets, comment or type no longer forces a new value; leaving the value blank keeps the current one (the PATCH omits `value`).
- Vercel Backend: secrets are now created as `sensitive` (the legacy `secret` type needs a pre-made Vercel secret and failed). Sensitive variables skip the Development target, which Vercel does not allow.
- Vercel Backend: .env import keeps the dialog open when some entries fail; errors now show inside dialogs, not behind them.
- GitHub Environments: New environment and Delete environment actions, so a repo with no environments is no longer a dead end; names are locked while editing; stale rows are cleared when a repo has no environments.
- Tests added for plain-value listing and value-less updates.
