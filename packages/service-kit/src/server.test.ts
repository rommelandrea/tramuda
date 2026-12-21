import { PROBLEM_CONTENT_TYPE } from '@tramuda/contracts'
import { afterEach, describe, expect, it } from 'vitest'
import { baseConfigProperties, loadConfig } from './config.ts'
import { createServer } from './server.ts'

const config = loadConfig(baseConfigProperties, {
  LOG_LEVEL: 'silent',
  MAX_REQUEST_BODY_BYTES: String(256 * 1024),
})

function build() {
  const app = createServer({ name: 'test', version: '0.0.0', config })
  app.post('/echo', async (req) => ({ size: JSON.stringify(req.body).length }))
  app.get('/boom', async () => {
    throw new Error('database password is hunter2')
  })
  return app
}

let app: ReturnType<typeof build>
afterEach(async () => app?.close())

describe('createServer', () => {
  it('answers liveness', async () => {
    app = build()
    const res = await app.inject({ method: 'GET', url: '/health/live' })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ status: 'up' })
  })

  it('reports readiness from registered checks', async () => {
    app = build()
    app.readiness.add('ok', () => true)
    app.readiness.add('broken', () => {
      throw new Error('down')
    })
    const res = await app.inject({ method: 'GET', url: '/health/ready' })
    expect(res.statusCode).toBe(503)
    expect(res.json()).toEqual({ status: 'down', checks: { ok: 'up', broken: 'down' } })
  })

  it('rejects bodies over the limit with a 413 problem', async () => {
    app = build()
    const res = await app.inject({
      method: 'POST',
      url: '/echo',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ data: 'x'.repeat(300 * 1024) }),
    })
    expect(res.statusCode).toBe(413)
    expect(res.headers['content-type']).toContain(PROBLEM_CONTENT_TYPE)
    expect(res.json()).toMatchObject({ status: 413, code: 'request.too_large' })
  })

  it('never leaks internal error messages', async () => {
    app = build()
    const res = await app.inject({ method: 'GET', url: '/boom' })
    expect(res.statusCode).toBe(500)
    expect(res.body).not.toContain('hunter2')
    expect(res.json()).toMatchObject({
      status: 500,
      code: 'internal',
      title: 'Internal Server Error',
    })
  })

  it('returns a problem for unknown routes', async () => {
    app = build()
    const res = await app.inject({ method: 'GET', url: '/nope' })
    expect(res.statusCode).toBe(404)
    expect(res.json()).toMatchObject({ code: 'route.not_found' })
  })

  it('propagates a well-formed request id and replaces a malicious one', async () => {
    app = build()
    const good = await app.inject({
      method: 'GET',
      url: '/health/live',
      headers: { 'x-request-id': 'abc12345-def' },
    })
    expect(good.headers['x-request-id']).toBe('abc12345-def')

    const bad = await app.inject({
      method: 'GET',
      url: '/health/live',
      headers: { 'x-request-id': 'evil\nlog line' },
    })
    expect(bad.headers['x-request-id']).not.toContain('evil')
  })
})
