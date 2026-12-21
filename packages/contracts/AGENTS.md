# @tramuda/contracts

Single source of truth for everything that crosses a process boundary:
HTTP bodies, NATS subjects, domain events, shared limits.

- Schemas are TypeBox (`typebox` 1.x). Every object schema sets
  `additionalProperties: false` and an `$id`.
- A breaking change to a subject or event means a new major (`.v2`); the old
  one stays until no service uses it.
- No runtime dependencies besides `typebox`. No I/O.
- Test: `pnpm --filter @tramuda/contracts test`.
