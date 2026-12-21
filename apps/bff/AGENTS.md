# apps/bff

The only component exposed to the Internet. Browser → BFF → services.

- Owns: sessions (Valkey, from step 2), CSRF, rate limiting, authorization
  checks, response composition, streaming chunk bytes to the upload/download
  services over internal HTTP. Control messages go to services over NATS
  request/reply using subjects from `@tramuda/contracts`.
- Has no database.

## Layout

```
src/
  main.ts                 load config → buildApp → start
  app.ts                  plugin order: kit → nats → security headers → routes
  config.ts               env schema
  plugins/                security-headers.ts (helmet); later session, csrf, rate-limit
  routes/index.ts         route map, everything under /api/v1
  routes/<feature>/       one encapsulated plugin per feature (meta, transfers, ...)
test/
  helper.ts               buildTestApp() for inject() tests
```

Rules: every route declares TypeBox schemas for input and every response
status; auth hooks are registered inside the feature plugins that need them;
request bodies are capped at `MAX_REQUEST_BODY_BYTES` (2 MiB default).
Full conventions: `docs/architecture/repository-structure.md`.

Run locally: `mise run infra:up` then `pnpm --filter @tramuda/bff dev`.
Test: `pnpm --filter @tramuda/bff test`.
