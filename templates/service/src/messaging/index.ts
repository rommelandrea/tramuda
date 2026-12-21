import type { App } from '@tramuda/service-kit'
import fp from 'fastify-plugin'
import { registerPing } from './commands/ping.ts'

export const SUBJECT_PREFIX = '__SUBJECT__'

/**
 * NATS side of the service. Request/reply handlers live in commands/<action>.ts,
 * JetStream consumers in events/<event>.ts; register each one here.
 * Validate every payload with its schema from @tramuda/contracts and verify the
 * internal identity token before acting.
 */
async function messaging(app: App) {
  registerPing(app, SUBJECT_PREFIX)
}

export default fp(messaging, {
  name: '__NAME__/messaging',
  fastify: '5.x',
  dependencies: ['@tramuda/nats'],
})
