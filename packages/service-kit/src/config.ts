import {
  DEFAULT_MAX_REQUEST_BODY_BYTES,
  MAX_REQUEST_BODY_BYTES_CEILING,
  MIN_REQUEST_BODY_BYTES,
} from '@tramuda/contracts'
import { type Static, type TObject, type TProperties, Type } from 'typebox'
import { Value } from 'typebox/value'

/**
 * Settings every process understands. Services extend them with their own
 * properties; see `loadConfig`.
 */
export const baseConfigProperties = {
  NODE_ENV: Type.Union(
    [Type.Literal('production'), Type.Literal('development'), Type.Literal('test')],
    { default: 'production' },
  ),
  HOST: Type.String({ default: '0.0.0.0', minLength: 1 }),
  PORT: Type.Integer({ minimum: 1, maximum: 65535, default: 3000 }),
  LOG_LEVEL: Type.Union(
    ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'].map((l) => Type.Literal(l)),
    { default: 'info' },
  ),
  /** Hard limit for every HTTP request body; see @tramuda/contracts limits. */
  MAX_REQUEST_BODY_BYTES: Type.Integer({
    minimum: MIN_REQUEST_BODY_BYTES,
    maximum: MAX_REQUEST_BODY_BYTES_CEILING,
    default: DEFAULT_MAX_REQUEST_BODY_BYTES,
  }),
  /** Time allowed to finish in-flight work on SIGTERM before forcing exit. */
  SHUTDOWN_TIMEOUT_MS: Type.Integer({ minimum: 1_000, maximum: 120_000, default: 10_000 }),
  /** Trust X-Forwarded-* only when running behind a known reverse proxy. */
  TRUST_PROXY: Type.Boolean({ default: false }),
}

export const BaseConfig = Type.Object(baseConfigProperties)
export type BaseConfig = Static<typeof BaseConfig>

export class ConfigError extends Error {
  readonly issues: readonly string[]

  constructor(issues: readonly string[]) {
    super(`invalid configuration:\n  - ${issues.join('\n  - ')}`)
    this.name = 'ConfigError'
    this.issues = issues
  }
}

/**
 * Builds a validated, frozen configuration from environment variables.
 *
 * - Only keys declared in the schema are read; the rest of the environment is ignored.
 * - Strings are converted to numbers and booleans, defaults are applied.
 * - On error, the message lists every invalid key but never echoes a value,
 *   so secrets cannot leak into logs. The process must not start.
 */
export function loadConfig<P extends TProperties>(
  properties: P,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Readonly<Static<TObject<P>>> {
  const schema = Type.Object(properties, { additionalProperties: false })
  const raw: Record<string, unknown> = {}
  for (const key of Object.keys(properties)) {
    const value = env[key]
    if (value !== undefined && value !== '') raw[key] = value
  }
  const value = Value.Convert(schema, Value.Default(schema, raw))
  const errors = Value.Errors(schema, value)
  if (errors.length > 0) {
    throw new ConfigError(
      errors.map((e) => `${e.instancePath.replace(/^\//, '') || '(root)'}: ${e.message}`),
    )
  }
  return Object.freeze(value as Static<TObject<P>>)
}
