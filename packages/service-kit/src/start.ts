import closeWithGrace from 'close-with-grace'
import type { FastifyInstance } from 'fastify'

/**
 * Starts listening and wires graceful shutdown: on SIGTERM/SIGINT or a fatal
 * error, stop accepting requests, finish in-flight work, close dependencies
 * (plugins' onClose hooks). Exits with code 1 if startup fails.
 */
export async function start(app: FastifyInstance): Promise<void> {
  const { HOST, PORT, SHUTDOWN_TIMEOUT_MS } = app.config

  closeWithGrace({ delay: SHUTDOWN_TIMEOUT_MS }, async ({ err, signal }) => {
    if (err) app.log.fatal({ err }, 'fatal error, shutting down')
    else app.log.info({ signal }, 'shutting down')
    await app.close()
  })

  try {
    await app.listen({ host: HOST, port: PORT })
  } catch (err) {
    app.log.fatal({ err }, 'startup failed')
    process.exit(1)
  }
}
