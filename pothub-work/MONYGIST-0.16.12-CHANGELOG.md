# MonyGist 0.16.12

Fixes the Vercel build failures (tsc --noEmit) reported on commit 4d553f0.

- Icon: added the missing `plug` icon used by the Connect everything menu item (TS2322).
- Codelab: restored the missing `remoteSession` / `remoteBusy` state used by the persistent sandbox controls, typed the `setup` field returned by /api/sandbox/create, removed the unused `idToken` import (TS2304, TS2339, TS6133).
- toolAgent: removed the unused `ProviderErr` import (TS6133).
- Storage: imported `useDialog` (TS2552).
- Dialog: the React `KeyboardEvent` type shadowed the DOM `KeyboardEvent` in the document key listener; the React one is now imported as `ReactKeyboardEvent` (TS2769).
