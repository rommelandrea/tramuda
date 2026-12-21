import { readFile } from 'node:fs/promises'
import { connect, credsAuthenticator, type NatsConnection } from '@nats-io/transport-node'
import type { FastifyInstance } from 'fastify'
import fp from 'fastify-plugin'
import { Type } from 'typebox'

export const natsConfigProperties = {
  NATS_URL: Type.String({ default: 'nats://localhost:4222', minLength: 1 }),
  /** Path to a .creds file with this component's own NATS user (least privilege). */
  NATS_CREDS_FILE: Type.Optional(Type.String({ minLength: 1 })),
}

export interface NatsPluginOptions {
  /** Connection name shown in NATS monitoring, usually the component name. */
  name: string
  url: string
  credsFile?: string | undefined
}

declare module 'fastify' {
  interface FastifyInstance {
    readonly nats: NatsConnection
  }
}

/**
 * Connects to NATS and exposes the connection as `app.nats`, registers the
 * `nats` readiness check and drains the connection on close (in-flight
 * messages are processed first).
 */
async function nats(app: FastifyInstance, opts: NatsPluginOptions) {
  const authenticator = opts.credsFile
    ? credsAuthenticator(await readFile(opts.credsFile))
    : undefined

  const nc = await connect({
    servers: opts.url.split(','),
    name: opts.name,
    maxReconnectAttempts: -1,
    ...(authenticator && { authenticator }),
  })

  app.decorate('nats', nc)

  app.readiness.add('nats', async () => {
    if (nc.isClosed()) return false
    await nc.flush()
    return true
  })

  app.addHook('onClose', async () => {
    if (!nc.isClosed()) await nc.drain()
  })
}

export default fp(nats, {
  name: '@tramuda/nats',
  fastify: '5.x',
  dependencies: ['@tramuda/health'],
})
