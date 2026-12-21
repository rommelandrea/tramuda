import { DEFAULT_MAX_REQUEST_BODY_BYTES } from '@tramuda/contracts'
import { Type } from 'typebox'
import { describe, expect, it } from 'vitest'
import { baseConfigProperties, ConfigError, loadConfig } from './config.ts'

describe('loadConfig', () => {
  it('applies defaults', () => {
    const config = loadConfig(baseConfigProperties, {})
    expect(config.PORT).toBe(3000)
    expect(config.MAX_REQUEST_BODY_BYTES).toBe(DEFAULT_MAX_REQUEST_BODY_BYTES)
    expect(config.TRUST_PROXY).toBe(false)
    expect(Object.isFrozen(config)).toBe(true)
  })

  it('converts strings from the environment', () => {
    const config = loadConfig(baseConfigProperties, { PORT: '8080', TRUST_PROXY: 'true' })
    expect(config.PORT).toBe(8080)
    expect(config.TRUST_PROXY).toBe(true)
  })

  it('ignores variables that are not in the schema', () => {
    const config = loadConfig(baseConfigProperties, { UNRELATED: 'x' })
    expect(config).not.toHaveProperty('UNRELATED')
  })

  it('rejects a body limit above the ceiling', () => {
    expect(() => loadConfig(baseConfigProperties, { MAX_REQUEST_BODY_BYTES: '999999999' })).toThrow(
      ConfigError,
    )
  })

  it('reports missing required settings without echoing values', () => {
    const props = { ...baseConfigProperties, SECRET_KEY: Type.String({ minLength: 32 }) }
    try {
      loadConfig(props, { SECRET_KEY: 'too-short-but-secret' })
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError)
      expect((error as ConfigError).message).toContain('SECRET_KEY')
      expect((error as ConfigError).message).not.toContain('too-short-but-secret')
    }
  })
})
