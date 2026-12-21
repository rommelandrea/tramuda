import underPressure from '@fastify/under-pressure'
import type { FastifyInstance } from 'fastify'
import fp from 'fastify-plugin'
import { sendProblem } from './error-handler.ts'

export interface LoadSheddingOptions {
  /** Event loop delay above which requests get 503 (0 disables the check). */
  maxEventLoopDelayMs: number
}

/**
 * Sheds load with @fastify/under-pressure instead of letting latency grow
 * without bound: answers 503 + Retry-After as an RFC 9457 problem.
 * Health probes opt out (see plugins/health.ts).
 */
async function loadShedding(app: FastifyInstance, opts: LoadSheddingOptions) {
  await app.register(underPressure, {
    maxEventLoopDelay: opts.maxEventLoopDelayMs,
    maxEventLoopUtilization: 0.98,
    pressureHandler: (req, reply, type) => {
      req.log.warn({ type }, 'under pressure, shedding request')
      reply.header('retry-after', '5')
      return sendProblem(reply, req, {
        status: 503,
        title: 'Service Unavailable',
        code: 'service.overloaded',
      })
    },
  })
}

export default fp(loadShedding, { name: '@tramuda/load-shedding', fastify: '5.x' })
