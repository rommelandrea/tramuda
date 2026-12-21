import closeWithGrace from 'close-with-grace'
import type { FastifyInstance } from 'fastify'
import type { BaseConfig } from './config.ts'

/**
 * Starts listening and wires graceful shutdown: on SIGTERM/SIGINT or a fatal
 * error, stop accepting requests, finish in-flight work, close dependencies.
 */
export async function runServer(app: FastifyInstance, config: BaseConfig): Promise<void> {
  closeWithGrace({ delay: config.SHUTDOWN_TIMEOUT_MS }, async ({ err, signal }) => {
    if (err) app.log.fatal({ err }, 'fatal error, shutting down')
    else app.log.info({ signal }, 'shutting down')
    await app.close()
  })
  await app.listen({ host: config.HOST, port: config.PORT })
}
