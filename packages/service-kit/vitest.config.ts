import { defineProject } from 'vitest/config'

export default defineProject({
  resolve: { conditions: ['@tramuda/source'] },
  test: { name: 'service-kit', environment: 'node' },
})
