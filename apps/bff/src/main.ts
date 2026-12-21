import { connectNats, runServer } from '@tramuda/service-kit'
import { buildApp, SERVICE_NAME } from './app.ts'
import { loadBffConfig } from './config.ts'

const config = loadBffConfig()
const app = await buildApp(config)
try {
  await connectNats(app, SERVICE_NAME, config)
  await runServer(app, config)
} catch (err) {
  app.log.fatal({ err }, 'startup failed')
  process.exit(1)
}
