import { PROBLEM_CONTENT_TYPE } from '@tramuda/contracts'
import { afterEach, describe, expect, it } from 'vitest'
import { baseConfigProperties, loadConfig } from '../src/config.ts'
import { defineError } from '../src/errors.ts'
import { type App, createServer } from '../src/server.ts'

const config = loadConfig(baseConfigProperties, {
  LOG_LEVEL: 'silent',
  MAX_REQUEST_BODY_BYTES: String(256 * 1024),
})

const Teapot = defineError('test.teapot', 'short and stout', 418)

async function build(): Promise<App> {
  const app = createServer({ name: 'test', version: '0.0.0', config })
  app.post('/echo', async (req) => ({ size: JSON.stringify(req.body).length }))
  app.get('/boom', async () => {
    throw new Error('database password is hunter2')
  })
  app.get('/teapot', async () => {
    throw new Teapot()
  })
  await app.ready()
  return app
}

let app: App | undefined
afterEach(async () => {
  await app?.close()
  app = undefined
})

describe('createServer', () => {
  it('answers liveness', async () => {
    app = await build()
    const res = await app.inject({ method: 'GET', url: '/health/live' })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ status: 'up' })
  })

  it('reports readiness from registered checks', async () => {
    app = createServer({ name: 'test', version: '0.0.0', config })
    await app.after()
    app.readiness.add('ok', () => true)
    app.readiness.add('broken', () => {
      throw new Error('down')
    })
    const res = await app.inject({ method: 'GET', url: '/health/ready' })
    expect(res.statusCode).toBe(503)
    expect(res.json()).toEqual({ status: 'down', checks: { ok: 'up', broken: 'down' } })
  })

  it('rejects bodies over the limit with a 413 problem', async () => {
    app = await build()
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
    app = await build()
    const res = await app.inject({ method: 'GET', url: '/boom' })
    expect(res.statusCode).toBe(500)
    expect(res.body).not.toContain('hunter2')
    expect(res.json()).toMatchObject({
      status: 500,
      code: 'internal',
      title: 'Internal Server Error',
    })
  })

  it('maps typed errors to their code and status', async () => {
    app = await build()
    const res = await app.inject({ method: 'GET', url: '/teapot' })
    expect(res.statusCode).toBe(418)
    expect(res.json()).toMatchObject({ code: 'test.teapot', detail: 'short and stout' })
  })

  it('returns a problem for unknown routes', async () => {
    app = await build()
    const res = await app.inject({ method: 'GET', url: '/nope' })
    expect(res.statusCode).toBe(404)
    expect(res.json()).toMatchObject({ code: 'route.not_found' })
  })

  it('propagates a well-formed request id and replaces a malicious one', async () => {
    app = await build()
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

  it('decorates the validated config', async () => {
    app = await build()
    expect(app.config.MAX_REQUEST_BODY_BYTES).toBe(256 * 1024)
  })
})

describe('defineError', () => {
  it('rejects codes that are not lowercase and dotted', () => {
    expect(() => defineError('NotFound', 'x', 404)).toThrow(TypeError)
  })
})
