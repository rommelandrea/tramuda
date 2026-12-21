# Repository setup (maintainer, one time)

Settings that live in GitHub, not in files. Do them once, in this order.
Everything else (workflows, Renovate config, templates, CODEOWNERS) is already
in the repository.

## 1. General settings

Settings → General:

- Features: **Discussions** on, **Wiki** off, **Projects** on.
- Pull Requests: allow **squash merging** only (turn off merge commits and
  rebase merging); default commit message: **Pull request title and description**.
- Turn on **Always suggest updating pull request branches**, **Allow auto-merge**,
  **Automatically delete head branches**.

## 2. Actions

Settings → Actions → General:

- Workflow permissions: **Read repository contents and packages permissions**;
  leave "Allow GitHub Actions to create and approve pull requests" **off**.
- Fork pull request workflows: **Require approval for first-time contributors**.
- Actions permissions: allow all actions, and turn on **Require actions to be
  pinned to a full-length commit SHA** if your account shows it.

## 3. Security (Settings → Advanced Security)

- **Private vulnerability reporting**: enable (SECURITY.md links to it).
- **Dependency graph**: enable.
- **Dependabot alerts**: enable. **Dependabot security updates**: leave **off**
  (Renovate opens the fix PRs, also for vulnerabilities).
- **Grouped security updates / version updates**: off (no `dependabot.yml`).
- **Code scanning → CodeQL analysis → Set up → Default**: languages
  JavaScript/TypeScript and GitHub Actions, query suite "Default".
- **Secret Protection**: enable **Secret scanning** and **Push protection**.

## 4. Protect `main` (ruleset)

Settings → Rules → Rulesets → **New ruleset → Import a ruleset**, and pick
[`.github/rulesets/main-protection.json`](../../.github/rulesets/main-protection.json).
It applies to the default branch and enforces:

- changes only through pull requests (0 approvals: GitHub does not let you
  approve your own PR), all review threads resolved, squash merge only;
- required checks `ci-ok` and `security-ok` (the aggregate jobs of the `ci` and
  `security` workflows);
- linear history, no force pushes, no deletion; nobody can bypass, admins included.

## 5. Renovate

Install the [Renovate GitHub App](https://github.com/apps/renovate) for this
repository only. It reads `renovate.json5`; the first PR it opens is the
onboarding/dependency dashboard. Then enable the
[Dependency Dashboard](https://docs.renovatebot.com/key-concepts/dashboard/) issue
that Renovate creates.

## 6. Secrets (Settings → Secrets and variables → Actions)

| Secret                    | Needed for                          | How                                                                                                   |
| ------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `RELEASE_PLEASE_TOKEN`    | release PRs that trigger CI         | Fine-grained PAT, only this repo, permissions Contents + Pull requests: Read and write, 1 year expiry |
| `CLAUDE_CODE_OAUTH_TOKEN` | manual `claude` workflow (optional) | `claude setup-token` locally, or use `ANTHROPIC_API_KEY` instead                                      |

GHCR publishing uses the built-in `GITHUB_TOKEN`; nothing to configure. After the
first release, open each package on GitHub (Packages) and set it **Public**.

## 7. Project board

Projects → New project → **Board**, name "Tramuda roadmap", then link it to the
repository (Projects tab of the repository → Link a project). Suggested:
columns Backlog / Ready / In progress / In review / Done, a "Step" single-select
field (1 Foundations, 2 Upload/Download, 3 Web UI, 4 Distribution), and the
built-in workflows "Item added → Backlog", "PR merged → Done", "Auto-add issues
from rommelandrea/tramuda".
