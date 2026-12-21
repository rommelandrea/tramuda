# `services/__NAME__`

<!-- One paragraph: the single responsibility of this service. If it does not fit in
     one short row of the "Catalogo dei microservizi" table, split or merge it. -->

- Owns: Postgres schema `__SUBJECT__` (its own DB user; never query other schemas).
- Commands (NATS request/reply): `tramuda.__SUBJECT__.<action>.v1`
- Publishes events: (list)
- Listens to events: (list)

Run: `pnpm --filter @tramuda/__NAME__ dev` (needs `mise run infra:up`).
Test: `pnpm --filter @tramuda/__NAME__ test`.
