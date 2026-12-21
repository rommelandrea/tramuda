import {
  DEFAULT_MAX_REQUEST_BODY_BYTES,
  MAX_REQUEST_BODY_BYTES_CEILING,
  MIN_REQUEST_BODY_BYTES,
} from '@tramuda/contracts'
import envSchema from 'env-schema'
import { type Static, type TObject, type TProperties, Type } from 'typebox'

/**
 * Settings every process understands. Each component spreads these into its
 * own schema in `src/config.ts` and adds what it needs.
 *
 * Configuration comes only from environment variables (no config files, no
 * per-environment branches, no NODE_ENV checks): behaviour is driven by
 * explicit settings.
 */
export const baseConfigProperties = {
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
  /** Max time to receive a whole request. Bodies are ≤ 2 MiB, so 30 s is generous. */
  REQUEST_TIMEOUT_MS: Type.Integer({ minimum: 1_000, maximum: 300_000, default: 30_000 }),
  /** Longer than the idle timeout of any load balancer in front (often 60 s). */
  KEEP_ALIVE_TIMEOUT_MS: Type.Integer({ minimum: 1_000, maximum: 600_000, default: 72_000 }),
  /** Time allowed to finish in-flight work on SIGTERM before forcing exit. */
  SHUTDOWN_TIMEOUT_MS: Type.Integer({ minimum: 1_000, maximum: 120_000, default: 10_000 }),
  /** Trust X-Forwarded-* only when running behind a known reverse proxy. */
  TRUST_PROXY: Type.Boolean({ default: false }),
  /** Load shedding: answer 503 when the event loop lags more than this (0 = off). */
  MAX_EVENT_LOOP_DELAY_MS: Type.Integer({ minimum: 0, maximum: 60_000, default: 1_000 }),
}

export const BaseConfig = Type.Object(baseConfigProperties)
export type BaseConfig = Static<typeof BaseConfig>

export class ConfigError extends Error {
  constructor(message: string) {
    super(`invalid configuration: ${message}`)
    this.name = 'ConfigError'
  }
}

/**
 * Builds a validated, frozen configuration from environment variables with
 * env-schema: strings are coerced, defaults applied, unknown variables dropped.
 * Error messages name the invalid keys but never echo values (no secret leaks).
 * A process with invalid configuration must not start.
 */
export function loadConfig<P extends TProperties>(
  properties: P,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Readonly<Static<TObject<P>>> {
  const schema = Type.Object(properties)
  const data: Record<string, string> = {}
  for (const key of Object.keys(properties)) {
    const value = env[key]
    if (value !== undefined && value !== '') data[key] = value
  }
  try {
    const config = envSchema<Static<TObject<P>>>({
      schema: schema as unknown as Record<string, unknown>,
      data,
      env: false,
      dotenv: false,
    })
    return Object.freeze(config)
  } catch (error) {
    throw new ConfigError((error as Error).message)
  }
}
