# @tramuda/service-kit

Everything a Tramuda process needs so that each service stays small.

- `loadConfig(props)`: env vars → validated, frozen config. Unknown or bad
  values stop the process; error messages never echo values.
- `createServer()`: Fastify with the global body limit
  (`MAX_REQUEST_BODY_BYTES`, 2 MiB default), request ids, redacted pino logs,
  RFC 9457 problem responses, `/health/live` and `/health/ready`.
- `connectNats()`: NATS connection with readiness check and drain on close.
- `runServer()`: listen + graceful shutdown (close-with-grace).

Rules: no business logic here; anything added must be needed by at least two
components. Test: `pnpm --filter @tramuda/service-kit test`.
