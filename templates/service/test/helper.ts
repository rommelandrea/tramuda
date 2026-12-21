import type { App } from '@tramuda/service-kit'
import { afterEach } from 'vitest'
import { buildApp } from '../src/app.ts'
import { loadServiceConfig } from '../src/config.ts'

/**
 * Builds a ready service for inject() tests and closes it after the test.
 * Env overrides are merged on top of quiet defaults.
 */
export async function buildTestApp(env: Record<string, string> = {}): Promise<App> {
  const config = loadServiceConfig({ LOG_LEVEL: 'silent', ...env })
  const app = buildApp({ config, nats: false })
  await app.ready()
  opened.push(app)
  return app
}

const opened: App[] = []
afterEach(async () => {
  await Promise.all(opened.splice(0).map((app) => app.close()))
})
