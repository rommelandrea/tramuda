import { randomUUID } from 'node:crypto'
import {
  LivenessReport,
  PROBLEM_CONTENT_TYPE,
  type ProblemDetails,
  ReadinessReport,
} from '@tramuda/contracts'
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyRequest,
  LogController,
} from 'fastify'
import type { BaseConfig } from './config.ts'
import { ReadinessRegistry } from './health.ts'

declare module 'fastify' {
  interface FastifyInstance {
    readonly readiness: ReadinessRegistry
  }
}

export interface ServerOptions {
  /** Component name, e.g. "bff" or "transfer"; appears in every log line. */
  name: string
  version: string
  config: BaseConfig
}

/** Client-provided request ids are accepted only in this shape (no log injection). */
const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/

/** Log paths that must never be written in clear. */
export const REDACTED_LOG_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-internal-token"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.token',
  '*.otp',
  '*.code',
  '*.secret',
]

/**
 * Creates the Fastify instance shared by the BFF and every service:
 * body limit, request ids, redacted JSON logs, RFC 9457 errors and
 * /health/live + /health/ready.
 */
export function createServer({ name, version, config }: ServerOptions): FastifyInstance {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      base: { service: name, version },
      redact: { paths: REDACTED_LOG_PATHS, censor: '[redacted]' },
    },
    bodyLimit: config.MAX_REQUEST_BODY_BYTES,
    trustProxy: config.TRUST_PROXY,
    logController: new LogController({ requestIdLogLabel: 'requestId' }),
    genReqId: (req) => {
      const header = req.headers['x-request-id']
      return typeof header === 'string' && REQUEST_ID.test(header) ? header : randomUUID()
    },
    return503OnClosing: true,
    forceCloseConnections: 'idle',
  })

  app.decorate('readiness', new ReadinessRegistry())

  app.addHook('onRequest', async (req, reply) => {
    reply.header('x-request-id', req.id)
  })

  app.setErrorHandler((error: FastifyError, req, reply) => {
    const status =
      error.statusCode !== undefined && error.statusCode >= 400 && error.statusCode < 600
        ? error.statusCode
        : 500
    if (status >= 500) req.log.error({ err: error }, 'request failed')
    else req.log.info({ err: { code: error.code, message: error.message } }, 'request rejected')

    return sendProblem(reply, req, {
      status,
      title: status >= 500 ? 'Internal Server Error' : titleFor(status),
      // Client errors may describe what was wrong; server errors never leak internals.
      ...(status < 500 && {
        detail: error.validation ? 'request validation failed' : error.message,
      }),
      code: codeFor(error, status),
    })
  })

  app.setNotFoundHandler((req, reply) =>
    sendProblem(reply, req, { status: 404, title: 'Not Found', code: 'route.not_found' }),
  )

  app.get(
    '/health/live',
    { logLevel: 'warn', schema: { response: { 200: LivenessReport } } },
    async () => ({ status: 'up' as const }),
  )

  app.get(
    '/health/ready',
    { logLevel: 'warn', schema: { response: { 200: ReadinessReport, 503: ReadinessReport } } },
    async (_req, reply) => {
      const report = await app.readiness.run()
      return reply.code(report.status === 'up' ? 200 : 503).send(report)
    },
  )

  return app
}

type ProblemInput = Omit<ProblemDetails, 'type' | 'requestId'> & { type?: string }

export function sendProblem(
  reply: {
    code: (n: number) => unknown
    type: (t: string) => unknown
    send: (b: unknown) => unknown
  },
  req: FastifyRequest,
  problem: ProblemInput,
) {
  const body: ProblemDetails = { type: 'about:blank', ...problem, requestId: req.id }
  reply.code(problem.status)
  reply.type(PROBLEM_CONTENT_TYPE)
  return reply.send(body)
}

function codeFor(error: FastifyError, status: number): string {
  if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE') return 'request.too_large'
  if (error.validation) return 'request.invalid'
  if (error.code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE') return 'request.unsupported_media_type'
  if (status === 429) return 'request.rate_limited'
  if (status >= 500) return 'internal'
  return 'request.rejected'
}

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  413: 'Content Too Large',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
}

function titleFor(status: number): string {
  return TITLES[status] ?? 'Request Error'
}
