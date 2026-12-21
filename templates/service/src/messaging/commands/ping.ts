import { commandSubject } from '@tramuda/contracts'
import type { App } from '@tramuda/service-kit'

/**
 * Example request/reply handler: answers `tramuda.__SUBJECT__.ping.v1`.
 * Replace it with real commands; keep one file per command.
 */
export function registerPing(app: App, subjectPrefix: string): void {
  const sub = app.nats.subscribe(commandSubject(subjectPrefix, 'ping'), {
    queue: subjectPrefix,
    callback: (err, msg) => {
      if (err) return app.log.error({ err }, 'ping subscription failed')
      msg.respond(JSON.stringify({ pong: true }))
    },
  })
  app.addHook('onClose', async () => sub.unsubscribe())
}
