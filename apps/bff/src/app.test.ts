import { afterEach, describe, expect, it } from 'vitest'
import { buildApp } from './app.ts'
import { loadBffConfig } from './config.ts'

let app: Awaited<ReturnType<typeof buildApp>> | undefined
afterEach(async () => app?.close())

describe('bff', () => {
  it('exposes public limits on /api/v1/meta', async () => {
    app = await buildApp(loadBffConfig({ LOG_LEVEL: 'silent', TRAMUDA_VERSION: '1.2.3' }))
    const res = await app.inject({ method: 'GET', url: '/api/v1/meta' })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({
      name: 'tramuda',
      version: '1.2.3',
      limits: { maxRequestBodyBytes: 2 * 1024 * 1024 },
    })
  })

  it('sends strict security headers', async () => {
    app = await buildApp(loadBffConfig({ LOG_LEVEL: 'silent' }))
    const res = await app.inject({ method: 'GET', url: '/api/v1/meta' })
    expect(res.headers['content-security-policy']).toContain("default-src 'none'")
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['referrer-policy']).toBe('no-referrer')
  })
})
