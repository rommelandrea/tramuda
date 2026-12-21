import { baseConfigProperties, loadConfig, natsConfigProperties } from '@tramuda/service-kit'
import { Type } from 'typebox'

/** Every setting of the __NAME__ service. Only environment variables, validated at startup. */
export const configProperties = {
  ...baseConfigProperties,
  ...natsConfigProperties,
  /** Set by the image build. */
  TRAMUDA_VERSION: Type.String({ default: '0.0.0-dev' }),
  // Add this service's own settings here, always with bounds and a safe default.
}

export type Config = ReturnType<typeof loadServiceConfig>

export function loadServiceConfig(env?: Readonly<Record<string, string | undefined>>) {
  return loadConfig(configProperties, env)
}
