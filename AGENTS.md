# AGENTS Guide (Repository Scope)

This file defines contributor rules for all files in this repository.

## Mission

Treat this codebase as a production-bound MVP for security software:
- prioritize reliability,
- avoid temporary hacks,
- document architecture and deployment impacts.

## Standards

1. **TypeScript-first**
   - New source files should be TypeScript (`.ts`/`.tsx`) unless tooling requires otherwise.
2. **Deployment-safe changes**
   - Any platform/build config change should be validated with `bun run build`.
3. **Security-aware defaults**
   - Prefer explicit env var handling.
   - Avoid exposing sensitive internals in client code.
4. **Documentation discipline**
   - Update `README.md` and `docs/ARCHITECTURE.md` when architecture or deployment behavior changes.

## UI/Theming constraints

When editing visual styles/components:
- Do **not** use dark-blue/cyan primary button palettes.
- Do **not** use brutalist style.
- Preferred palettes: black, gold, violet, dark green, wood brown, yellow, white.

## Suggested pre-commit checks

Run before committing when relevant:

```bash
bun run lint
bun run build
```

If a check fails due environment limitations, document the limitation in your summary.
