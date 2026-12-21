import { baseConfigProperties, loadConfig, natsConfigProperties } from '@tramuda/service-kit'
import { Type } from 'typebox'

export const bffConfigProperties = {
  ...baseConfigProperties,
  ...natsConfigProperties,
  /** Version reported by /api/v1/meta; set by the image build. */
  TRAMUDA_VERSION: Type.String({ default: '0.0.0-dev' }),
}

export type BffConfig = ReturnType<typeof loadBffConfig>

export function loadBffConfig(env?: Readonly<Record<string, string | undefined>>) {
  return loadConfig(bffConfigProperties, env)
}
