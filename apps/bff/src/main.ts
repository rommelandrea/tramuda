import { start } from '@tramuda/service-kit'
import { buildApp } from './app.ts'
import { loadServiceConfig } from './config.ts'

const app = buildApp({ config: loadServiceConfig() })
await start(app)
