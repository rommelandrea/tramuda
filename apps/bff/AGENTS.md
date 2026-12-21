# apps/bff

The only component exposed to the Internet. Browser → BFF → services.

- Owns: sessions (Valkey, from step 2), CSRF, rate limiting, authorization
  checks, response composition, streaming chunk bytes to the upload/download
  services over internal HTTP. Control messages go to services over NATS
  request/reply using subjects from `@tramuda/contracts`.
- Has no database.
- Every route declares TypeBox schemas for body, params, query and response
  (`additionalProperties: false`). Errors are RFC 9457 problems from the kit.
- Every request body is capped at `MAX_REQUEST_BODY_BYTES` (2 MiB default).

Run locally: `mise run infra:up` then `pnpm --filter @tramuda/bff dev`.
Test: `pnpm --filter @tramuda/bff test`.
