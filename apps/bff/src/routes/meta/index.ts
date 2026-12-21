import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { InstanceMeta } from '@tramuda/contracts'

export interface MetaRoutesOptions {
  version: string
}

/** GET /api/v1/meta: public limits the web app needs before uploading. No auth. */
const metaRoutes: FastifyPluginAsyncTypebox<MetaRoutesOptions> = async (app, opts) => {
  app.get('/', { schema: { response: { 200: InstanceMeta } } }, async () => ({
    name: 'tramuda' as const,
    version: opts.version,
    limits: { maxRequestBodyBytes: app.config.MAX_REQUEST_BODY_BYTES },
  }))
}

export default metaRoutes
