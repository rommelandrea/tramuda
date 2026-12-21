import { type Static, Type } from 'typebox'

/**
 * Problem Details for HTTP APIs (RFC 9457), the only error shape returned by
 * the BFF and the services. Never carries stack traces or internal details.
 */
export const ProblemDetails = Type.Object(
  {
    type: Type.String({ default: 'about:blank' }),
    title: Type.String(),
    status: Type.Integer({ minimum: 400, maximum: 599 }),
    detail: Type.Optional(Type.String()),
    instance: Type.Optional(Type.String()),
    /** Stable, machine-readable error code, e.g. "request.too_large". */
    code: Type.Optional(Type.String({ pattern: '^[a-z0-9_.]+$' })),
    /** Correlation id of the request, to quote when reporting a problem. */
    requestId: Type.Optional(Type.String()),
  },
  { $id: 'ProblemDetails', additionalProperties: false },
)
export type ProblemDetails = Static<typeof ProblemDetails>

export const PROBLEM_CONTENT_TYPE = 'application/problem+json'
