import { describe, expect, it } from 'vitest'
import { buildTestApp } from './helper.ts'

describe('GET /api/v1/meta', () => {
  it('exposes the public limits', async () => {
    const app = await buildTestApp({ TRAMUDA_VERSION: '1.2.3' })
    const res = await app.inject({ method: 'GET', url: '/api/v1/meta' })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({
      name: 'tramuda',
      version: '1.2.3',
      limits: { maxRequestBodyBytes: 2 * 1024 * 1024 },
    })
  })
})
