/**
 * Resolve workspace packages (@tramuda/*) to their TypeScript sources through
 * the "@tramuda/source" export condition, so tests never need a build.
 * Vitest runs tests in Vite's SSR environment, hence the ssr settings.
 */
const conditions = ['@tramuda/source']

export const sourceResolution = {
  resolve: { conditions },
  ssr: { resolve: { conditions, externalConditions: conditions } },
}
