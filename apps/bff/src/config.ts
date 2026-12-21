import { baseConfigProperties, loadConfig, natsConfigProperties } from '@tramuda/service-kit'
import { Type } from 'typebox'

/** Every setting of the BFF. Only environment variables, validated at startup. */
export const configProperties = {
  ...baseConfigProperties,
  ...natsConfigProperties,
  /** Version reported by /api/v1/meta; set by the image build. */
  TRAMUDA_VERSION: Type.String({ default: '0.0.0-dev' }),
}

export type Config = ReturnType<typeof loadServiceConfig>

export function loadServiceConfig(env?: Readonly<Record<string, string | undefined>>) {
  return loadConfig(configProperties, env)
}
