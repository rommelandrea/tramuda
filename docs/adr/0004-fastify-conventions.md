# 0004. Fastify conventions and component layout

- Status: accepted
- Date: 2026-12-21

## Context

The BFF and about ten services are Fastify applications. Without a shared
layout each one drifts, and agents generate different structures every time.
The maintainer asked to follow the Fastify best practices published by one of
its creators (github.com/mcollina/skills, skill "fastify").

## Decision

Adopt those practices, with three deliberate adaptations:

- **Folder layout and plugin rules** as in
  [repository-structure.md](../architecture/repository-structure.md):
  `main.ts` / `app.ts` / `config.ts` / `plugins/` / `routes/<feature>/` /
  `messaging/` / `domain/` / `repositories/` / `test/helper.ts`.
- **Kept from the skill**: fastify-plugin for shared plugins, encapsulated route
  plugins with prefixes, TypeBox type provider, env-schema for configuration,
  `@fastify/error` typed errors, `@fastify/under-pressure`, close-with-grace,
  health endpoints, explicit timeouts, pino redaction, `inject()` tests through
  a `buildTestApp` helper.
- **Adapted 1, no `@fastify/autoload`**: routes and plugins are registered
  explicitly. Autoload imports files at runtime from a folder, which behaves
  differently in Node type stripping, Vitest and compiled output, and hides
  the route map from readers and agents.
- **Adapted 2, compiled images**: the skill suggests running `.ts` directly
  with Node type stripping. We do that in development, but images ship
  compiled JavaScript because Node does not strip types inside
  `node_modules`, where workspace packages land after `pnpm deploy`.
- **Adapted 3, Vitest instead of node:test**: Vitest was already chosen for
  coverage, projects and Testcontainers integration (architecture doc).

## Consequences

Every component looks the same, new ones come from `templates/service`, and
cross-cutting behaviour (errors, limits, health, shedding) lives once in the
service kit. Adding a feature means one folder under `routes/` or
`messaging/` plus one line in its `index.ts`.
