# Repository structure

The folder tree is part of the architecture: every file has one obvious place,
so humans and AI agents find things without searching. When something does not
fit, change this document (and add an ADR if it is a real decision) before
inventing a new folder.

## Monorepo

```
tramuda/
├── AGENTS.md                  instructions for AI agents (CLAUDE.md and Copilot point here)
├── README.md  CONTRIBUTING.md  SECURITY.md  CODE_OF_CONDUCT.md  SUPPORT.md  CHANGELOG.md  LICENSE
├── mise.toml                  toolchain versions + every task (`mise tasks`)
├── package.json               root dev tools only (Biome, TypeScript, Vitest, Lefthook, commitlint)
├── pnpm-workspace.yaml        workspace globs, dependency catalog, supply-chain settings
├── tsconfig.base.json         compiler options shared by every package
├── tsconfig.json              project references → `tsc -b` builds dist/ for images
├── tsconfig.check.json        type check of everything incl. tests (`mise run typecheck`)
├── vitest.config.ts           one Vitest project per package
├── biome.json  lefthook.yml  commitlint.config.js  renovate.json5
├── release-please-config.json  .release-please-manifest.json
│
├── apps/                      deployables that face users
│   ├── bff/                   Fastify BFF: the only public API
│   └── web/                   Angular app (step 3)
├── services/                  one folder per microservice (`mise run new:service <name>`)
├── packages/                  libraries shared by apps and services (never deployed alone)
│   ├── contracts/             TypeBox schemas: HTTP bodies, NATS subjects, events, limits
│   └── service-kit/           Fastify server factory and cross-cutting plugins
├── templates/
│   └── service/               the verified template copied by `new:service`
├── scripts/                   small Node scripts used by mise tasks and CI
├── docker/                    Dockerfiles (one shared for every Node component)
├── deploy/
│   ├── compose/               Docker Compose: dev infrastructure now, full stack in step 4
│   └── helm/                  Helm chart (step 4)
├── docs/
│   ├── architecture/          architecture (Italian), functional analysis, this file
│   ├── adr/                   architecture decision records
│   └── maintainers/           one-time GitHub setup, release notes for maintainers
└── .github/
    ├── workflows/             ci, security, scorecard, release, claude
    ├── rulesets/              importable branch rulesets
    ├── ISSUE_TEMPLATE/  PULL_REQUEST_TEMPLATE.md  CODEOWNERS  copilot-instructions.md
```

Dependency direction is one way: `apps/*` and `services/*` → `packages/service-kit`
→ `packages/contracts`. Services never import other services or apps; they
talk over NATS or internal HTTP using `contracts`.

## A Fastify component (BFF and every service)

```
services/<name>/
├── AGENTS.md            purpose, owned data, subjects published/consumed, how to test
├── package.json         "main": "./dist/main.js" (CI builds an image for it)
├── tsconfig.json        build config (src only) referencing the packages it uses
├── vitest.config.ts
├── src/
│   ├── main.ts          entry point, side effects only: load config → buildApp → start
│   ├── app.ts           buildApp(options): createServer + plugin registration order
│   ├── config.ts        env schema: base + infrastructure + own settings
│   ├── plugins/         infrastructure and cross-cutting plugins (fastify-plugin),
│   │                    e.g. postgres.ts, security-headers.ts; decorate + readiness + onClose
│   ├── routes/          HTTP API, encapsulated plugin per feature
│   │   ├── index.ts     registers every feature with its prefix (the route map)
│   │   └── <feature>/
│   │       ├── index.ts     route declarations (schema + handler wiring)
│   │       ├── handlers.ts  handlers, when index.ts grows past a few routes
│   │       └── schemas.ts   route-local schemas; shared ones live in packages/contracts
│   ├── messaging/       NATS side: index.ts registers handlers
│   │   ├── commands/<action>.ts   request/reply handlers  (tramuda.<service>.<action>.vN)
│   │   └── events/<event>.ts      JetStream consumers     (tramuda.evt.<aggregate>.<event>.vN)
│   ├── domain/          business rules as pure functions and types: policies, state
│   │                    machines. No Fastify, no I/O: unit tested in isolation.
│   ├── repositories/    data access for this service's own Postgres schema, one file
│   │                    per aggregate; SQL lives here and nowhere else
│   └── errors.ts        typed errors with defineError('<service>.<reason>', ..., status)
├── migrations/          SQL migrations of the service schema (services with a database)
└── test/
    ├── helper.ts        buildTestApp(): ready app for inject(), closed after each test
    └── *.test.ts        API and integration tests (Testcontainers for real dependencies)
```

Only create the folders a component needs: a service without HTTP routes keeps
an empty `routes/index.ts`; `domain/`, `repositories/`, `migrations/` appear with
the first file that belongs there.

Unit tests of pure code sit next to it (`src/domain/policy.test.ts`); tests that
start the app or real dependencies go in `test/`.

## Fastify conventions

From the Fastify best practices (mcollina/skills) adapted to Tramuda; the reasons
are in [ADR 0004](../adr/0004-fastify-conventions.md).

1. **Everything is a plugin.** Infrastructure plugins (`plugins/`) use
   `fastify-plugin` with a `name` and `dependencies`, decorate the instance
   (`app.nats`, later `app.db`), add a readiness check and close their resource
   in `onClose`. Feature routes are encapsulated plugins, so hooks such as
   authentication stay local to the feature that needs them.
2. **Explicit registration, no autoload.** `app.ts` and `routes/index.ts` list
   plugins in order; the route map is greppable and works the same in dev
   (type stripping), tests (Vitest) and production (compiled).
3. **Build vs start.** `buildApp()` never listens and never awaits plugin
   loading; `start()` from the kit listens, wires graceful shutdown
   (close-with-grace) and logs startup failures. Tests use `inject()`.
4. **Schema first.** Every route declares `body`/`params`/`querystring` and
   `response` schemas with TypeBox, typed through
   `@fastify/type-provider-typebox`. Response schemas also speed up
   serialization and stop accidental data leaks.
5. **Configuration** only from environment variables, validated with
   env-schema at startup; no config files, no per-environment branches, no
   `NODE_ENV` checks. Component settings travel to plugins as options.
6. **Errors** are typed (`defineError`, built on `@fastify/error`) and rendered
   as RFC 9457 problems by the kit; 5xx never expose messages.
7. **Production defaults in the kit:** body limit, request and keep-alive
   timeouts, load shedding with `@fastify/under-pressure` (probes excluded),
   `/health/live` and `/health/ready`, redacted structured logs with request ids.
