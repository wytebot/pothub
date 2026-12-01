# Cloud Agent GitHub flow setup

MonyGist uses GitHub Actions hosted runners. It does **not** require a separate VPS runner for cloud repair.

## App flow

1. A signed-in Pro user sends a code task with a GitHub repository tag.
2. MonyGist reads repository context for the chat response and starts background dispatch in parallel.
3. The client installs `.github/workflows/monygist-agent.yml` and `scripts/monygist-agent.mjs` only if missing. Existing conflicting worker files are never overwritten.
4. The client checks that repository Actions variables `MONYGIST_PROVIDER`, `MONYGIST_MODEL` and secret `MONYGIST_API_KEY` (or provider-specific key secret) exist.
5. The backend verifies Pro entitlement and dispatches `workflow_dispatch` to GitHub Actions.
6. The workflow uses GitHub-hosted Linux, gathers bounded tracked-file context, requests patch bundles from the configured AI provider, applies safe edits/deletions, installs dependencies, runs tests/build, and performs up to three repair cycles when checks fail.
7. On success, staged verified changes are committed and pushed to the dispatched branch.
8. A repair patch and summary artifact are uploaded for 14 days. Deployments → GitHub → MonyGist Cloud Agent shows recent run statuses, steps, logs, cancel and retry; active jobs are polled every 8 seconds.

## One-time repository setup

In Deployments → GitHub → select repository → **MonyGist Cloud Agent**:
- Choose AI provider.
- Enter provider model ID. A comma-separated model chain is supported for the same provider.
- Enter provider API key and save.

MonyGist stores the key as a sealed/encrypted GitHub Actions secret `MONYGIST_API_KEY`; the provider and model IDs are stored as repository Actions variables. GitHub does not return the secret after saving.

If automatic setup fails, the GitHub token needs repository Contents write (workflow/script installation), Actions workflow dispatch permission, and Actions variables/secrets write access. For a classic PAT, `repo` and `workflow` scopes are typically required; for fine-grained tokens, enable repository Contents read/write, Actions read/write, and Secrets/Variables write. Codelab remote command workflow installation also needs Contents write and dispatch needs Actions write; its command job itself is read-only and receives no provider secrets.

## Codelab remote command jobs

Codelab `remote <command>` dispatches the repo-installed `.github/workflows/monygist-codelab-command.yml` workflow on the selected branch. The command runs on an ephemeral GitHub-hosted runner, with read-only repository permissions and no project API-key secrets. The app polls status, steps, and job logs and exposes cancel/retry. The job workspace is the committed repository state; commit Codelab edits before dispatching. It is not a persistent terminal. The older persistent isolated shell is optional and requires its separate service only when users explicitly start that feature.

## Execution/verification limitations

- GitHub-hosted runners are ephemeral. This is not a persistent interactive shell.
- A run remains available when the user closes MonyGist.
- The app polls GitHub's workflow API for status and downloads job logs. It is not true live log streaming from the GitHub process.
- Jobs have a 20-minute workflow timeout and the AI repair loop is capped at three iterations.
- Network access during dependency installation/build is allowed by GitHub-hosted runner; project commands execute in the repository's job workspace.
- Branch protection can prevent direct pushes; a protected branch requires a suitable workflow/token configuration or manual PR workflow.
- Workflow and agent script are repository files; users should review the worker and protect their branches.
- Flutterwave is unchanged in this release.
