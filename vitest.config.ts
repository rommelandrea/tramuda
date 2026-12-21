import { defineConfig } from 'vitest/config'
import { sourceResolution } from './vitest.shared.ts'

export default defineConfig({
  ...sourceResolution,
  test: {
    projects: [
      'packages/*/vitest.config.ts',
      'apps/*/vitest.config.ts',
      'services/*/vitest.config.ts',
    ],
    coverage: {
      provider: 'v8',
      include: ['**/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/src/main.ts'],
      reporter: ['text', 'lcov'],
    },
  },
})
