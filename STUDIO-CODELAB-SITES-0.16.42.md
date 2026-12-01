# Studio, Codelab permissions and website analytics — 0.16.42

- Reworked App Builder Studio into a repository-first, card-based mobile workflow with a custom repository picker, optional live-site manifest inspection, build output controls, and a sticky build action.
- Added optional Android manifest permission selection for notifications, location, camera, microphone, contacts, nearby Wi-Fi and vibration. The selected permissions are passed through the GitHub Actions dispatch and applied to the Android manifest during the build. A selected manifest permission does not install a native plugin or guarantee the feature works by itself.
- Configured GitHub OAuth to request `repo`, `workflow`, and `delete_repo` scopes for Codelab's repository editing, Actions workflow, and repository deletion features.
- Improved GitHub 403/404 guidance and fine-grained token setup instructions.
- Changed the Codelab editor header back action to return to the file list while a file is open, rather than leaving the repository workspace.
- Changed bulk Codelab commits to sequential commits of at most 20 files each. Progress is reported per chunk; a lost GitHub ref-update response is verified against the live branch before retrying. If a later chunk fails, already-published chunks remain committed and uncommitted files remain staged.
- Added a custom website analysis selector, a dedicated analysis view, score indicators, donut charts, per-signal bars and detailed findings.
- Preserved the existing project structure and root Vercel package manifest.

## Verification

- TypeScript/TSX transpile syntax checks: pass for all modified TS/TSX files.
- Native-dialog guard: pass.
- GitHub Android workflow YAML parse: pass.
- Full dependency-enabled Vite/TypeScript production build: not run; dependency installation timed out in this environment.
