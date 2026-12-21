import { baseConfigProperties, loadConfig, natsConfigProperties } from '@tramuda/service-kit'
import { Type } from 'typebox'

export const configProperties = {
  ...baseConfigProperties,
  ...natsConfigProperties,
  TRAMUDA_VERSION: Type.String({ default: '0.0.0-dev' }),
  // Add this service's own settings here, with defaults and bounds.
}

export type Config = ReturnType<typeof loadServiceConfig>

export function loadServiceConfig(env?: Readonly<Record<string, string | undefined>>) {
  return loadConfig(configProperties, env)
}
