# @tramuda/service-kit

Everything a Tramuda Fastify process needs, so each service stays small.

```
src/
  config.ts               loadConfig() with env-schema, baseConfigProperties
  server.ts               createServer(): Fastify + TypeBox type provider + kit plugins
  start.ts                start(): listen + graceful shutdown + startup failure logging
  errors.ts               defineError() typed errors (@fastify/error)
  plugins/
    error-handler.ts      RFC 9457 problems, 404 handler
    health.ts             /health/live, /health/ready, app.readiness registry
    load-shedding.ts      @fastify/under-pressure → 503 problem
    nats.ts               app.nats, readiness check, drain on close
test/                     inject() tests of the kit
```

Rules: no business logic; anything added must be needed by at least two
components. Infrastructure plugins follow the same pattern as `nats.ts`:
fastify-plugin with a name, decorate, readiness check, close in `onClose`.
Test: `pnpm --filter @tramuda/service-kit test`.
