# AGENTS.md

Instructions for AI coding agents (Claude Code, Codex, Copilot, Cursor, ...) and
for humans who like short docs. `CLAUDE.md` and `.github/copilot-instructions.md`
point here: edit only this file.

## Project

Tramuda: self-hosted, open source file transfer with expiring links.
Architecture (Italian, source of truth): `docs/architecture/architettura.md`,
use cases: `docs/architecture/analisi-funzionale.md`, decisions: `docs/adr/`.

## Commands (always through mise)

| Command                            | What it does                                               |
| ---------------------------------- | ---------------------------------------------------------- |
| `mise run setup`                   | install dependencies and git hooks                         |
| `mise run infra:up` / `infra:down` | local Postgres, NATS (JetStream), Valkey                   |
| `mise run dev`                     | BFF and services in watch mode                             |
| `mise run check`                   | **lint + types + tests: run before saying a task is done** |
| `mise run format`                  | Biome format and safe fixes                                |
| `mise run test:changed`            | tests of packages changed vs `origin/main` and dependents  |
| `mise run new:service <name>`      | create a service from `templates/service`                  |
| `mise run security`                | gitleaks, Trivy, actionlint, zizmor, hadolint              |

Single package: `pnpm --filter @tramuda/<name> test`.

## Layout

Full tree and the rules of each folder: `docs/architecture/repository-structure.md`
(read it before creating files or folders).

- `apps/bff` Fastify BFF, the only public API. `apps/web` Angular (later).
- `services/<name>` one microservice each: one responsibility, its own Postgres
  schema and NATS credentials.
- `packages/contracts` TypeBox schemas for every HTTP body, NATS subject, event, limit.
- `packages/service-kit` config, logging, errors, health, NATS, shutdown.
- `templates/service` the template used by `new:service`.
- `docker/` image build, `deploy/` Compose and (later) Helm.

## Rules

- Fastify: everything is a plugin; shared plugins use fastify-plugin with a
  name; routes are encapsulated per feature and registered explicitly (no
  autoload); `buildApp()` never listens, `start()` does. See ADR 0004.

- TypeScript strict, ESM, Node 26. Relative imports end in `.ts`
  (`rewriteRelativeImportExtensions`); only erasable syntax (no enums, no
  namespaces, no parameter properties).
- Biome is the only linter/formatter. Do not add ESLint, Prettier or Turborepo.
- Validate every input with a TypeBox schema from `packages/contracts`
  (`additionalProperties: false`). Never trust a user id from a request body.
- Every HTTP request body is at most `MAX_REQUEST_BODY_BYTES` (2 MiB default):
  large data is chunked. File bytes never travel over NATS.
- Errors are RFC 9457 problems via the service kit; never return stack traces
  or internal messages. Never log secrets, tokens, OTP codes, cookies or file
  contents.
- Config comes only from env vars validated by `loadConfig`; a service with bad
  config must not start.
- Dependencies: add to the `catalog` in `pnpm-workspace.yaml`, reference as
  `catalog:`. Install scripts are blocked unless listed in `allowBuilds`.
- Commits and PR titles follow Conventional Commits; PRs are squash-merged.
- Do not edit `CHANGELOG.md` (release-please owns it) or `pnpm-lock.yaml` by hand.
- GitHub Actions: pin actions by full commit SHA, declare minimal `permissions`
  per job, never use `pull_request_target`.

## Before you finish

1. `mise run check` passes.
2. Tests cover the change; docs and the nearest `AGENTS.md` are updated.
3. No new secrets (`mise run sec:secrets`).
