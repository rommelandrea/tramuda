import { randomUUID } from 'node:crypto'
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox'
import { ProblemDetails } from '@tramuda/contracts'
import Fastify, {
  type FastifyBaseLogger,
  type FastifyInstance,
  LogController,
  type RawReplyDefaultExpression,
  type RawRequestDefaultExpression,
  type RawServerDefault,
} from 'fastify'
import type { BaseConfig } from './config.ts'
import errorHandler from './plugins/error-handler.ts'
import health from './plugins/health.ts'
import loadShedding from './plugins/load-shedding.ts'

/** The Fastify instance type used everywhere: TypeBox schemas type requests and replies. */
export type App = FastifyInstance<
  RawServerDefault,
  RawRequestDefaultExpression,
  RawReplyDefaultExpression,
  FastifyBaseLogger,
  TypeBoxTypeProvider
>

declare module 'fastify' {
  interface FastifyInstance {
    /** Validated base configuration. Component-specific settings travel as plugin options. */
    readonly config: Readonly<BaseConfig>
  }
}

export interface ServerOptions {
  /** Component name, e.g. "bff" or "transfer"; appears in every log line. */
  name: string
  version: string
  config: Readonly<BaseConfig>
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
 * Creates the Fastify instance shared by the BFF and every service, with the
 * cross-cutting plugins already registered:
 * body limit, timeouts, request ids, redacted JSON logs, RFC 9457 errors,
 * load shedding, /health/live and /health/ready, shared schemas.
 *
 * Feature code goes into the component's own plugins/ and routes/ folders.
 */
export function createServer({ name, version, config }: ServerOptions): App {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      base: { service: name, version },
      redact: { paths: REDACTED_LOG_PATHS, censor: '[redacted]' },
    },
    bodyLimit: config.MAX_REQUEST_BODY_BYTES,
    requestTimeout: config.REQUEST_TIMEOUT_MS,
    keepAliveTimeout: config.KEEP_ALIVE_TIMEOUT_MS,
    trustProxy: config.TRUST_PROXY,
    logController: new LogController({ requestIdLogLabel: 'requestId' }),
    genReqId: (req) => {
      const header = req.headers['x-request-id']
      return typeof header === 'string' && REQUEST_ID.test(header) ? header : randomUUID()
    },
    return503OnClosing: true,
    forceCloseConnections: 'idle',
  }).withTypeProvider<TypeBoxTypeProvider>()

  app.decorate('config', config)
  app.addSchema(ProblemDetails)

  app.addHook('onRequest', async (req, reply) => {
    reply.header('x-request-id', req.id)
  })

  app.register(errorHandler)
  app.register(health)
  app.register(loadShedding, { maxEventLoopDelayMs: config.MAX_EVENT_LOOP_DELAY_MS })

  return app
}
