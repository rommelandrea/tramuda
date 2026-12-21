import { connectNats, runServer } from '@tramuda/service-kit'
import { buildApp, SERVICE_NAME } from './app.ts'
import { loadServiceConfig } from './config.ts'

const config = loadServiceConfig()
const app = await buildApp(config)
try {
  const nats = await connectNats(app, SERVICE_NAME, config)

  // Register NATS request/reply handlers and JetStream consumers here, using
  // subjects and schemas from @tramuda/contracts, e.g.:
  //   nats.subscribe(commandSubject('__SUBJECT__', 'ping'), { callback: ... })
  void nats

  await runServer(app, config)
} catch (err) {
  app.log.fatal({ err }, 'startup failed')
  process.exit(1)
}
