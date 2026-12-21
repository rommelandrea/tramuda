import { readFile } from 'node:fs/promises'
import { connect, credsAuthenticator, type NatsConnection } from '@nats-io/transport-node'
import type { FastifyInstance } from 'fastify'
import { Type } from 'typebox'

export const natsConfigProperties = {
  NATS_URL: Type.String({ default: 'nats://localhost:4222', minLength: 1 }),
  /** Path to a .creds file with this component's own NATS user (least privilege). */
  NATS_CREDS_FILE: Type.Optional(Type.String({ minLength: 1 })),
}

export interface NatsOptions {
  NATS_URL: string
  NATS_CREDS_FILE?: string
}

/**
 * Connects to NATS, registers a readiness check and drains the connection
 * when the server closes (in-flight messages are processed first).
 */
export async function connectNats(
  app: FastifyInstance,
  name: string,
  config: NatsOptions,
): Promise<NatsConnection> {
  const authenticator = config.NATS_CREDS_FILE
    ? credsAuthenticator(await readFile(config.NATS_CREDS_FILE))
    : undefined

  const nc = await connect({
    servers: config.NATS_URL.split(','),
    name,
    maxReconnectAttempts: -1,
    ...(authenticator && { authenticator }),
  })

  app.readiness.add('nats', async () => {
    if (nc.isClosed()) return false
    await nc.flush()
    return true
  })

  app.addHook('onClose', async () => {
    if (!nc.isClosed()) await nc.drain()
  })

  return nc
}
