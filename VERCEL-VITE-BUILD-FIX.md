# Vercel Vite build fix

This patch makes CI/Vercel installation explicitly include `devDependencies` (where Vite and TypeScript are declared), and uses the repository's `npm run build` script rather than an overridden direct `vite build` command.

## Vercel project dashboard must match the repository configuration

- Root Directory: `.` (the repository root; this ZIP contains the current app package at root)
- Install Command: `npm install --include=dev --no-audit --no-fund`
- Build Command: `npm run build`
- Output Directory: `dist`
- Framework Preset: `Vite`
- Redeploy with **Use existing Build Cache** disabled once

If the dashboard's Build Command override is still set to `vite build`, clear/replace it with `npm run build`; dashboard overrides can take precedence over `vercel.json`.

A `package-lock.json` could not be generated in this environment because the npm registry is unavailable and dependencies are not cached. Generate and commit it locally with `npm install --include=dev` when network access is available.
