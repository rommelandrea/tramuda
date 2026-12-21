import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import type { Config } from '../config.ts'

export interface RoutesOptions {
  config: Config
}

/**
 * Internal HTTP routes, called only by the BFF (never exposed to the Internet).
 * Most services need none: commands arrive over NATS (see ../messaging).
 * Services that receive or stream file bytes (upload, download) register one
 * folder per feature here, e.g. `await app.register(chunkRoutes, { prefix: '/internal/v1/chunks' })`.
 */
const routes: FastifyPluginAsyncTypebox<RoutesOptions> = async () => {}

export default routes
