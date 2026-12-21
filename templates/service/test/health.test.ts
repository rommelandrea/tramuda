import { describe, expect, it } from 'vitest'
import { buildTestApp } from './helper.ts'

describe('__NAME__', () => {
  it('is alive', async () => {
    const app = await buildTestApp()
    const res = await app.inject({ method: 'GET', url: '/health/live' })
    expect(res.statusCode).toBe(200)
  })
})
