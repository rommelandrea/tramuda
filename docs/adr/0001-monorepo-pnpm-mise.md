# 0001. pnpm monorepo driven by mise, without Turborepo

- Status: accepted
- Date: 2026-12-21

## Context

Tramuda is made of a BFF, about ten microservices, an Angular app and shared
packages, maintained by one person and contributors with very different setups.
AI agents also work on the code and need one predictable way to run things.

## Decision

- A single pnpm workspace (`apps/*`, `services/*`, `packages/*`), with a pnpm
  `catalog` so every shared dependency has exactly one version.
- mise pins Node, pnpm and every CLI tool in `mise.toml` and is the only entry
  point for commands (`mise run <task>`), locally and in CI.
- No Turborepo: it caused more problems than it solved for the maintainer.
  Incremental builds use TypeScript project references (`tsc -b`); affected
  packages are selected with pnpm filters (`--filter "...[origin/main]"`).

## Consequences

One command set for humans, agents and CI. No remote build cache: CI caches the
pnpm store and TypeScript build info instead. If the workspace grows large
enough for builds to hurt, revisit with measurements.
