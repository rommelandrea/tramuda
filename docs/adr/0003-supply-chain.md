# 0003. Supply chain security for a one-person open source project

- Status: accepted
- Date: 2026-12-21

## Context

The project is public on GitHub, maintained by one person, and its images will
run on other people's servers. A compromised dependency, action or release would
hurt users directly.

## Decision

- **Updates**: Renovate opens all update PRs (npm, Docker, mise tools, GitHub
  Actions, later Helm), grouped, with a minimum release age. Dependabot is used
  only for vulnerability **alerts**, not PRs.
- **pnpm hardening**: `minimumReleaseAge` 3 days, `trustPolicy: no-downgrade`,
  `blockExoticSubdeps`, install scripts denied unless allowed in `allowBuilds`.
- **Secrets**: gitleaks in a pre-commit hook and in CI; GitHub secret scanning
  with push protection.
- **Static analysis**: CodeQL, Trivy (filesystem, config and images), zizmor and
  actionlint for the workflows, hadolint for Dockerfiles, dependency review on PRs,
  OpenSSF Scorecard weekly.
- **Workflows**: actions pinned by commit SHA, minimal `permissions` per job,
  `persist-credentials: false`, no `pull_request_target`, no secrets on PRs from
  forks, security tools run as CLIs installed by mise where possible (fewer
  third-party actions with access to the token).
- **Releases**: built only by GitHub Actions from tags created by release-please;
  multi-arch images on GHCR signed with cosign (keyless), with SBOM and build
  provenance attestations.
- **Repository rules**: `main` accepts changes only through pull requests with
  green checks; no force pushes or deletions. With one maintainer, zero
  approvals are required (GitHub does not allow approving your own PR).
- **AI in CI**: the Claude Code action runs only when the maintainer starts it
  manually, never automatically on PRs from forks.

## Consequences

More PRs to merge (mitigated by grouping and auto-merge of green patch/minor
updates). A slower path for urgent upstream fixes because of the release-age
delay; security updates can bypass it explicitly.
