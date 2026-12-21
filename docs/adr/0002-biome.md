# 0002. Biome instead of ESLint and Prettier

- Status: accepted
- Date: 2026-12-21

## Context

ESLint + Prettier need many plugins and configs; Biome covers TypeScript,
JavaScript, JSON and CSS in one fast tool. Biome does not yet understand Angular
templates, so angular-eslint template rules would be lost.

## Decision

Biome is the only linter and formatter. Mitigations for Angular templates:
`strictTemplates` and extended diagnostics as errors in the Angular compiler,
automated accessibility checks (axe) in Playwright tests, Biome HTML formatting
off for `.html` until it supports Angular, re-evaluated on each Biome update.

## Consequences

Faster checks and one config file. Some template-level lint rules are not
enforced until Biome supports Angular templates.
