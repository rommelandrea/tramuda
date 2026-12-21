import createError from '@fastify/error'

/**
 * Typed HTTP errors. Codes are stable, lowercase and dotted
 * ("transfer.not_found"); they end up in the `code` field of the RFC 9457
 * problem returned to the client.
 *
 *   export const TransferNotFound = defineError('transfer.not_found', 'transfer not found', 404)
 *   throw new TransferNotFound()
 *
 * Messages of 4xx errors are shown to clients: never put secrets, internal ids
 * of other users or stack details in them. 5xx messages are never shown.
 */
export function defineError<C extends string, S extends number>(
  code: C,
  message: string,
  statusCode: S,
) {
  if (!/^[a-z0-9_.]+$/.test(code)) throw new TypeError(`invalid error code "${code}"`)
  return createError(code, message, statusCode)
}
