import { type App, createServer, natsPlugin } from '@tramuda/service-kit'
import type { Config } from './config.ts'
import securityHeaders from './plugins/security-headers.ts'
import routes from './routes/index.ts'

export const SERVICE_NAME = 'bff'

export interface BuildOptions {
  config: Config
  /** Connect to NATS (default true). Tests that do not need it pass false. */
  nats?: boolean
}

/**
 * Builds the BFF: kit (errors, health, limits) → infrastructure plugins →
 * cross-cutting plugins → routes. Nothing listens here, so tests can inject.
 * Plugins load on `ready()` or `listen()`, so a dependency that is down fails
 * inside `start()`, which logs it.
 */
export function buildApp({ config, nats = true }: BuildOptions): App {
  const app = createServer({ name: SERVICE_NAME, version: config.TRAMUDA_VERSION, config })

  if (nats) {
    app.register(natsPlugin, {
      name: SERVICE_NAME,
      url: config.NATS_URL,
      credsFile: config.NATS_CREDS_FILE,
    })
  }
  app.register(securityHeaders)
  app.register(routes, { config })

  return app
}
