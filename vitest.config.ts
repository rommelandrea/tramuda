import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    // Resolve workspace packages to their TypeScript sources, no build needed.
    conditions: ['@tramuda/source'],
  },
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
