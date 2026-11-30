# MonyGist Cloud Agent setup

MonyGist cloud coding and repair tasks use **GitHub Actions hosted runners**. A separate VPS or self-hosted runner is not required for this workflow.

For the current integrated setup, configuration, project-type checks, artifacts, polling, cancellation, retry, and permissions, read:

- `CLOUD-AGENT-GITHUB-FLOW-0.16.10.md`
- `.github/workflows/monygist-agent.yml`
- `scripts/monygist-agent.mjs`

Configure each target repository in **Deployments → GitHub → MonyGist Cloud Agent**. MonyGist installs the managed workflow/script when missing and saves provider/model variables plus an encrypted API-key secret. Existing conflicting worker files are not overwritten.

Codelab `remote <command>` also uses a separate GitHub Actions workflow for one-shot commands on committed repository state. The optional persistent Codelab remote-shell feature is separate and still requires its own runner service only if explicitly started.
