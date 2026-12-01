# MonyGist 0.16.26

- Confirmed source Premium pricing is $2/week and $5/month, with duration selection (1–52 weeks / 1–24 months), no forced yearly plan, and manual renewal.
- Removed the APK/AAB cloud builder UI, chat build interception, Forge build-history tab, dispatch APIs, worker workflow, and native-build setup helper scripts. Users can ask AI coding agents to prepare Android projects and build using their own toolchain.
- Premium benefits copy now reflects AI coding assistance instead of MonyGist APK/AAB cloud building.
- Note: the screenshot's $7.99/month + yearly plan is an outdated deployment/app shell. The current source billing page is updated, but Vercel billing is unconfigured because FLW_SECRET_KEY and FLW_WEBHOOK_HASH (plus other required backend configuration) are missing. Deploy this version to update the app; configure billing env variables separately.
- Full production build not run: dependencies are not installed in this workspace.
