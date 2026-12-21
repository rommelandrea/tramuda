import type { HealthCheckStatus, ReadinessReport } from '@tramuda/contracts'

/** Returns normally when the dependency is usable; throws or returns false otherwise. */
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
