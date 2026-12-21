## What and why

<!-- What does this change and why? Link the issue: "Closes #123". -->

## How to test

<!-- Commands or steps a reviewer can follow. -->

## Checklist

- [ ] The PR title is a Conventional Commit (`feat(bff): ...`, `fix: ...`)
- [ ] `mise run check` passes locally
- [ ] Tests added or updated
- [ ] Docs and the relevant `AGENTS.md` updated
- [ ] Contracts changed in `packages/contracts` are backward compatible, or bump the subject/event major version
- [ ] Security impact considered (input validation, authorization, logging of personal data)
- [ ] ADR added in `docs/adr` for an architectural decision
