import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import type { Config } from '../config.ts'
import metaRoutes from './meta/index.ts'

export interface RoutesOptions {
  config: Config
}

/**
 * Public API, versioned under /api/v1. One folder per feature, registered
 * explicitly here (no autoload): the full route map is readable in one place.
 * Each feature is an encapsulated plugin, so its hooks (e.g. auth) stay local.
 */
const routes: FastifyPluginAsyncTypebox<RoutesOptions> = async (app, { config }) => {
  await app.register(metaRoutes, { prefix: '/api/v1/meta', version: config.TRAMUDA_VERSION })
}

export default routes
