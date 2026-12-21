import { createServer } from '@tramuda/service-kit'
import type { FastifyInstance } from 'fastify'
import type { Config } from './config.ts'

export const SERVICE_NAME = '__NAME__'

/**
 * Builds the HTTP side of the service (health endpoints and, only for
 * services that receive file bytes, internal streaming routes).
 * Never exposed to the Internet: only the BFF calls it.
 */
export async function buildApp(config: Config): Promise<FastifyInstance> {
  const app = createServer({ name: SERVICE_NAME, version: config.TRAMUDA_VERSION, config })
  return app
}
