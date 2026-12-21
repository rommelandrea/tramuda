import { defineProject } from 'vitest/config'

export default defineProject({
  resolve: { conditions: ['@tramuda/source'] },
  test: { name: '__NAME__', environment: 'node' },
})
