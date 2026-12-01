# MonyGist 0.16.39 — Android Build Studio UX

- Rebuilt App Builder navigation into Repositories, Studio and Build History.
- Reuses the GitHub credential connected in Codelab; no connect flow inside App Builder.
- Repository catalog limited by existing repository access policy, searchable, and opens inspection.
- Website URL inspection path added.
- PWA/manifest detection indicators, app identity, icon preview/upload, concise feature explanations, integration preview, links, appearance, output, workflow and quality cards.
- Mobile-first responsive cards and controls.
- Added AAB-only output value to API/workflow input validation; AAB-only validation and task guards are implemented in the worker; workflow execution still requires external verification.

## Verification caveats

The source was edited and duplicated root/nested app files synchronized. Full dependency-enabled build and workflow execution are not verified in this environment. The existing Forge server-dispatch architecture remains in place in this patch; this UX update does not yet migrate the worker into each user's repository or eliminate the central Forge configuration requirement.
