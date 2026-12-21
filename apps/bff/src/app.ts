import helmet from '@fastify/helmet'
import { InstanceMeta } from '@tramuda/contracts'
import { createServer } from '@tramuda/service-kit'
import type { FastifyInstance } from 'fastify'
import type { BffConfig } from './config.ts'

export const SERVICE_NAME = 'bff'

/** Builds the BFF without connecting to anything, so tests can inject requests. */
export async function buildApp(config: BffConfig): Promise<FastifyInstance> {
  const app = createServer({ name: SERVICE_NAME, version: config.TRAMUDA_VERSION, config })

  // The BFF only serves JSON: lock the browser down completely on API responses.
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    referrerPolicy: { policy: 'no-referrer' },
    strictTransportSecurity: { maxAge: 63_072_000, includeSubDomains: true, preload: false },
  })

  app.get('/api/v1/meta', { schema: { response: { 200: InstanceMeta } } }, async () => ({
    name: 'tramuda' as const,
    version: config.TRAMUDA_VERSION,
    limits: { maxRequestBodyBytes: config.MAX_REQUEST_BODY_BYTES },
  }))

  return app
}
