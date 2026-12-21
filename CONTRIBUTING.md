# Contributing to Tramuda

Thanks for your interest! This is a small project maintained by one person, so
a bit of process keeps it sustainable.

## Before you start

- **Bugs**: open an issue with the bug template. Security issues go through
  [SECURITY.md](SECURITY.md), never a public issue.
- **Features and larger changes**: open an issue first and wait for a reply, so
  nobody spends time on something that does not fit the architecture
  ([docs/architecture](docs/architecture/architettura.md)).
- Small fixes (typos, docs, obvious bugs) can go straight to a pull request.

## Development setup

Install [mise](https://mise.jdx.dev) and Docker, then:

```sh
mise install && mise run setup
mise run infra:up
mise run check
```

Every command is a mise task (`mise tasks`). Do not install global tools by hand:
add them to `mise.toml` so everyone gets the same version.

## Workflow (GitHub flow)

1. Fork the repository (or create a branch if you are a maintainer).
2. Create a branch from `main`: `feat/short-description`, `fix/...`, `docs/...`.
3. Commit using [Conventional Commits](https://www.conventionalcommits.org):
   `feat(bff): add transfer creation endpoint`. The commit hook checks it.
4. Run `mise run check` and make sure it passes.
5. Open a pull request against `main` and fill in the template.
6. CI must be green. Pull requests are **squash-merged**: the PR title becomes the
   commit message, so it must be a Conventional Commit too.

`main` is protected: no direct pushes, no force pushes, every change goes through
a pull request with passing checks.

## Coding guidelines

- TypeScript strict everywhere; no `any`, no non-null assertions.
- Lint and format with Biome (`mise run format`). No ESLint or Prettier.
- Every HTTP route and NATS message has a TypeBox schema in
  `packages/contracts` with `additionalProperties: false`.
- Errors are RFC 9457 problem responses and never leak internals.
- Tests with Vitest next to the code (`*.test.ts`). Integration tests use real
  dependencies (Testcontainers), not mocks.
- One service, one responsibility, one Postgres schema. New services come from
  `mise run new:service <name>`.
- An important architectural decision needs a short ADR in `docs/adr`.
- Dependencies: add them to the `catalog` in `pnpm-workspace.yaml` and reference
  them as `catalog:`. Think twice before adding one; prefer the platform.

## Definition of done

Tests, docs and the relevant `AGENTS.md` updated, ASVS checklist entry updated
where relevant, no known high or critical vulnerabilities.

## AI-assisted contributions

AI tools are welcome. Instructions for agents live in [AGENTS.md](AGENTS.md).
You remain responsible for every line you submit: review it, run the checks, and
do not submit code you do not understand.

## License

By contributing you agree that your contributions are licensed under the
[MIT License](LICENSE).
