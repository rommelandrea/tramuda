import { PROBLEM_CONTENT_TYPE, type ProblemDetails } from '@tramuda/contracts'
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import fp from 'fastify-plugin'

/** RFC 9457 problem responses for every error and unknown route. Never leaks internals. */
async function errorHandler(app: FastifyInstance) {
  app.setErrorHandler((error: FastifyError, req, reply) => {
    const status =
      error.statusCode !== undefined && error.statusCode >= 400 && error.statusCode < 600
        ? error.statusCode
        : 500
    if (status >= 500) req.log.error({ err: error }, 'request failed')
    else req.log.info({ err: { code: error.code, message: error.message } }, 'request rejected')

    return sendProblem(reply, req, {
      status,
      title: titleFor(status),
      // Client errors may describe what was wrong; server errors never do.
      ...(status < 500 && {
        detail: error.validation ? 'request validation failed' : error.message,
      }),
      code: codeFor(error, status),
    })
  })

  app.setNotFoundHandler((req, reply) =>
    sendProblem(reply, req, { status: 404, title: titleFor(404), code: 'route.not_found' }),
  )
}

export default fp(errorHandler, { name: '@tramuda/error-handler', fastify: '5.x' })

type ProblemInput = Omit<ProblemDetails, 'type' | 'requestId'> & { type?: string }

export function sendProblem(reply: FastifyReply, req: FastifyRequest, problem: ProblemInput) {
  const body: ProblemDetails = { type: 'about:blank', ...problem, requestId: req.id }
  return reply.code(problem.status).type(PROBLEM_CONTENT_TYPE).send(body)
}

/** Codes made with defineError are dotted (@fastify/error upper-cases them); Fastify's own are not. */
const OWN_CODE = /^[A-Z0-9_]+(\.[A-Z0-9_]+)+$/

function codeFor(error: FastifyError, status: number): string {
  if (status >= 500) return status === 503 ? 'service.unavailable' : 'internal'
  if (error.code && OWN_CODE.test(error.code)) return error.code.toLowerCase()
  if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE') return 'request.too_large'
  if (error.code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE') return 'request.unsupported_media_type'
  if (error.validation) return 'request.invalid'
  if (status === 429) return 'request.rate_limited'
  return 'request.rejected'
}

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  410: 'Gone',
  413: 'Content Too Large',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
  503: 'Service Unavailable',
}

function titleFor(status: number): string {
  return TITLES[status] ?? (status >= 500 ? 'Internal Server Error' : 'Request Error')
}
