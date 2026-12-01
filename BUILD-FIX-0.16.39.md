# MonyGist 0.16.39 Vercel TypeScript build fix

Removed unused import/variables from `src/pages/ForgeBuild.tsx` that caused `tsc --noEmit` to fail:
- `github` import
- `versions` constant
- `clearDraft` and `loaded` from draft autosave tuple
- unused `error` state value (setter retained)
- `hasManifest` local

Mirrored in `pothub-work/src/pages/ForgeBuild.tsx`.

This patch addresses the six TS6133 diagnostics shown in the Vercel log. It does not claim the full production build is verified; redeploy to confirm.
