import { type HealthCheckStatus, LivenessReport, ReadinessReport } from '@tramuda/contracts'
import type { FastifyInstance } from 'fastify'
import fp from 'fastify-plugin'

/** Returns normally (or true) when the dependency is usable; throws or returns false otherwise. */
export type ReadinessCheck = () => Promise<boolean | undefined> | boolean | undefined

const CHECK_TIMEOUT_MS = 2_000

export class ReadinessRegistry {
  readonly #checks = new Map<string, ReadinessCheck>()

  add(name: string, check: ReadinessCheck): void {
    if (this.#checks.has(name)) throw new Error(`readiness check "${name}" already registered`)
    this.#checks.set(name, check)
  }

  async run(): Promise<ReadinessReport> {
    const entries = await Promise.all(
      [...this.#checks].map(async ([name, check]) => [name, await runOne(check)] as const),
    )
    const checks = Object.fromEntries(entries) as Record<string, HealthCheckStatus>
    const status = entries.every(([, s]) => s === 'up') ? 'up' : 'down'
    return { status, checks }
  }
}

async function runOne(check: ReadinessCheck): Promise<HealthCheckStatus> {
  let timer: NodeJS.Timeout | undefined
  try {
    const timeout = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), CHECK_TIMEOUT_MS)
    })
    const ok = await Promise.race([Promise.resolve().then(check), timeout])
    return ok === false ? 'down' : 'up'
  } catch {
    return 'down'
  } finally {
    clearTimeout(timer)
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Plugins that own a dependency (NATS, Postgres, Valkey...) register a check here. */
    readonly readiness: ReadinessRegistry
  }
}

/** Probes are never shed by load shedding and log only warnings. */
const probe = { logLevel: 'warn' as const, config: { pressureHandler: () => undefined } }

/**
 * GET /health/live: the process is up (Kubernetes restarts it when this fails).
 * GET /health/ready: every registered dependency answers (traffic stops when this fails).
 */
async function health(app: FastifyInstance) {
  app.decorate('readiness', new ReadinessRegistry())

  app.get(
    '/health/live',
    { ...probe, schema: { response: { 200: LivenessReport } } },
    async () => ({ status: 'up' as const }),
  )

  app.get(
    '/health/ready',
    { ...probe, schema: { response: { 200: ReadinessReport, 503: ReadinessReport } } },
    async (_req, reply) => {
      const report = await app.readiness.run()
      return reply.code(report.status === 'up' ? 200 : 503).send(report)
    },
  )
}

export default fp(health, { name: '@tramuda/health', fastify: '5.x' })
