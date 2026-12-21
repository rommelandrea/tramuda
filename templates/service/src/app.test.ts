import { afterEach, describe, expect, it } from 'vitest'
import { buildApp } from './app.ts'
import { loadServiceConfig } from './config.ts'

let app: Awaited<ReturnType<typeof buildApp>> | undefined
afterEach(async () => app?.close())

describe('__NAME__', () => {
  it('is alive', async () => {
    app = await buildApp(loadServiceConfig({ LOG_LEVEL: 'silent' }))
    const res = await app.inject({ method: 'GET', url: '/health/live' })
    expect(res.statusCode).toBe(200)
  })
})
