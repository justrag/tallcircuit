# TallCircuit

`SPEC.md` is the source of truth for scope, behaviour and build order. Update it when a decision changes; keep it a description of the product, not a log.

## Commands

- `pnpm dev`: app on http://localhost:3000
- `pnpm check`: types, lint, and unit, story and end-to-end tests. Run before calling work finished.
- `pnpm test`: unit tests only. `pnpm test:stories` and `pnpm test:e2e` run the others.
- `pnpm db:start`, then `pnpm db:migrate`: local PostgreSQL in Docker, on port 5433. End-to-end tests need it.
- `pnpm db:generate`: writes a migration after a change to `src/adapters/drizzle/schema.ts`. Never edit a migration that has been committed.
- `pnpm test:image` (after `docker build --tag tallcircuit:test .`) and `pnpm test:backup`: run after a change to `server.ts`, `Dockerfile`, settings or tables.
- `pnpm evaluate`: sends prompts to the paid API. Run only when the user asks. Other tests must never call it; use `src/testing/fakeModel.ts`.
- `pnpm storybook`: components on http://localhost:6006

New components get a story. Stories run as browser tests, and accessibility problems fail them.

## Code style

- Plain functions and plain data. No classes, except where a library requires one.
- Keep `src/domain` pure: no packages, network, clock or randomness.
- Do not change inputs; return new values.
- Return expected errors as values, such as `{ ok: false, error }`. Throw only for bugs.
- Model variants with union types and exhaustive `switch`.
- Pass dependencies as arguments.
- Readable beats clever: no currying or `pipe` chains for their own sake.

## Boundaries

- Layers and allowed imports are defined in `eslint.config.js`.
- React Flow types stay in `src/features/canvas`.
- Every `ProjectRepository` operation takes the owner. A new one needs a test in `projectService.test.ts` that another user cannot use it.
- Every AI request goes through the gate in `src/server/gate.ts`, which reserves its cost.
- Settings are read only in `src/server/settings.ts`. A new one also goes in `.env.example`.
- Route loaders also run in the browser. Reach server-only code through server functions.

## Git

Local repository only. Do not add a remote or push.
