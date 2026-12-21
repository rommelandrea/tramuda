# Tramuda

**Open source, self-hosted file transfer with expiring links.**
Registered users upload one or more files and share them with a link; recipients
download without an account after confirming a one-time code sent to their email.

> _Tramudé_, in Piedmontese, means "to move, to transfer".

[![CI](https://github.com/rommelandrea/tramuda/actions/workflows/ci.yml/badge.svg)](https://github.com/rommelandrea/tramuda/actions/workflows/ci.yml)
[![Security](https://github.com/rommelandrea/tramuda/actions/workflows/security.yml/badge.svg)](https://github.com/rommelandrea/tramuda/actions/workflows/security.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/rommelandrea/tramuda/badge)](https://scorecard.dev/viewer/?uri=github.com/rommelandrea/tramuda)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> [!WARNING]
> Tramuda is under active development and **not ready for production yet**.
> Progress is tracked in the [project board](https://github.com/users/rommelandrea/projects).

## Highlights

- **Large files behind strict proxies**: every HTTP request body stays under 2 MiB
  (configurable); files are uploaded in chunks, resumed after interruptions and
  reassembled server-side.
- **Two transfer modes**: _secure_ (per-recipient links, code sent only to the
  listed emails) and _standard_ (shareable link, code sent to whoever opens it).
- **Passwordless accounts**: email one-time codes and optional passkeys;
  registration by invitation.
- **Security first**: requirements mapped to OWASP ASVS 5.0 level 2, signed images
  with SBOM and provenance, automated security scanning in CI.
- **Self-hosted**: published images for Docker Compose and a Helm chart for
  Kubernetes; nothing to compile. Italian and English.

## Architecture in one paragraph

An Angular web app talks only to a Fastify **BFF** (backend for frontend), which
composes small single-purpose **microservices** (identity, transfer, upload,
assembler, scanner, download, notification, retention, audit). Services talk over
**NATS** (request/reply for commands, JetStream for events), own their schema in
**PostgreSQL**, use **Valkey** for cache and sessions, and store files through a
storage adapter (Azure Blob Storage or local disk; more to come).
File bytes flow over internal HTTP streaming, never over NATS.

Full design (Italian): [docs/architecture](docs/architecture/architettura.md) ·
folder tree and Fastify conventions: [repository-structure.md](docs/architecture/repository-structure.md) ·
decisions: [docs/adr](docs/adr).

## Repository layout

```
apps/
  bff/              Fastify BFF, the only public API
  web/              Angular app (coming in step 3)
services/           one folder per microservice (created with `mise run new:service`)
packages/
  contracts/        shared TypeBox schemas, NATS subjects, limits
  service-kit/      config, logging, errors, health, NATS, graceful shutdown
templates/service/  verified template for new services
docker/             container image build
deploy/compose/     Docker Compose files (local infra today, full stack later)
docs/               architecture, ADRs
```

## Getting started (development)

Requirements: [mise](https://mise.jdx.dev) and Docker. mise installs the exact
versions of Node.js, pnpm and every CLI tool used by the project.

```sh
git clone https://github.com/rommelandrea/tramuda.git
cd tramuda
mise install            # toolchain
mise run setup          # dependencies + git hooks
mise run infra:up       # Postgres, NATS (JetStream), Valkey on localhost
mise run dev            # BFF and services in watch mode
mise run check          # lint, types, tests: run before every push
```

`mise tasks` lists every available command.

## Installing

Not available yet. Releases will publish signed multi-arch images to
`ghcr.io/rommelandrea/tramuda-<component>` and a Helm chart as an OCI artifact.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). To report a vulnerability, follow
[SECURITY.md](SECURITY.md); do not open a public issue.

## License

[MIT](LICENSE)
