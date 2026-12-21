# `services/__NAME__`

<!-- One paragraph: the single responsibility of this service. If it does not fit in
     one short row of the "Catalogo dei microservizi" table, split or merge it. -->

- Owns: Postgres schema `__SUBJECT__` (its own DB user; never query other schemas).
- Commands (NATS request/reply): `tramuda.__SUBJECT__.<action>.v1` → `src/messaging/commands/`
- Publishes events: (list)
- Listens to events: (list) → `src/messaging/events/`
- Internal HTTP routes (only if it handles file bytes): `src/routes/`

Layout and Fastify rules: `docs/architecture/repository-structure.md`.

Run: `pnpm --filter @tramuda/__NAME__ dev` (needs `mise run infra:up`).
Test: `pnpm --filter @tramuda/__NAME__ test`.
