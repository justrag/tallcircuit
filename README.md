# TallCircuit

Describe an electronic circuit in plain words, edit the diagram, and see every voltage, current and power.

**Try it: [tallcircuit.justrag.dev](https://tallcircuit.justrag.dev)**. You don't need an account. The [recorded example](https://tallcircuit.justrag.dev/edit?recorded=change) plays real AI answers, so it works even when the daily AI budget is used up.

![The AI suggests a new switch and a higher battery voltage. The changes are marked on the diagram and listed with checkboxes, above the buttons Accept and Cancel.](docs/review.png)

## What it does

1. **Describe** a circuit: "A 9 V battery feeds a 100 ohm resistor, followed by 220 ohm and 330 ohm in parallel." The AI turns it into parts and connections, and the app draws them.
2. **Edit** the diagram: add, move, connect and change parts, with undo.
3. **Ask for a change** in words. The app shows exactly what would change, and you accept all of it, some of it or nothing.
4. **Solve** it. The results appear on the diagram and in a table.
5. **Save** it. Every save is a revision that you can compare and restore.

It covers direct current with batteries, resistors, lamps and switches. It is for learning, not for designing real equipment.

![A solved Wheatstone bridge, with the current beside each part and a table of voltages, currents and powers.](docs/solved.png)

## How it is designed

**The AI only translates.** It turns words into parts and connections. Ordinary code calculates the results, places the parts and works out the differences, so those are never invented by a model.

**Nothing from the AI is applied without a person.** For a change, the model returns a whole edited circuit. The app compares it with the present one and builds the review list from the real differences, not from what the model says it did. Changes that depend on each other stay together, so accepting only part of a suggestion cannot leave a wire that leads nowhere.

**The solver handles any arrangement.** It uses modified nodal analysis, so it also solves circuits that series and parallel rules cannot, such as the bridge above. It explains short circuits and conflicting batteries by naming the parts.

**The AI is treated as untrusted.** It has two tools, and neither can save, or accepts a user or project ID. Its input is checked like any other, and errors go back to it so that it can try again.

**Spending has a hard limit.** The most that a request can cost is reserved in the database before the call, and corrected afterwards. Checking and reserving happen under one lock, so many requests at once cannot pass the daily budget together.

**Business rules do not depend on the framework, the database or the AI provider.** ESLint enforces the direction of imports:

| Folder | Contains | May import |
|---|---|---|
| `src/domain` | Circuit, changes, solver, wire routing. Pure functions, no packages | Nothing else |
| `src/application` | Use cases and the interfaces they need | `domain` |
| `src/adapters` | Drizzle and the AI model | `application`, `domain` |
| `src/server`, `src/routes`, `src/features` | Settings and wiring, pages, React components | See `eslint.config.js` |

Built with TanStack Start, React, TypeScript, React Flow, PostgreSQL, Drizzle, Better Auth, the Vercel AI SDK and Claude Haiku 5.5. It runs on one small server with Coolify. [SPEC.md](SPEC.md) describes every decision in detail.

## How it is tested

- **Properties:** random circuits must obey Kirchhoff's current law and use as much power as they supply. Random edits must leave every wire connected.
- **Against another program:** the results are compared with [ngspice](https://ngspice.sourceforge.io), an established circuit simulator.
- **Components:** every Storybook story runs in a real browser, with automatic accessibility checks.
- **The whole app:** Playwright describes, edits, solves, reviews, saves and restores, in the light and dark themes. The Docker image and restoring a backup have their own tests.
- **The AI:** automatic tests use a fake model and recorded answers, so they cost nothing. A separate evaluation sends prompts to the real model and compares circuits by their structure, without a second AI as judge.

**Speed:** dragging a part in a 100-part circuit runs at 60 frames per second on a laptop with a Ryzen 7 8840HS, even at a junction of 20 parts. Every step redraws the affected wires. The router tries near joining points first and drops a route as soon as it costs more than the best one so far.

I built this with Claude Code. [CLAUDE.md](CLAUDE.md) contains the rules it worked under.

## Run it

Needs Node 24 and pnpm 11.

```sh
pnpm install
pnpm exec playwright install chromium # only for tests
pnpm dev
```

Two features need settings. Copy the example file to `.env`, which Git ignores, fill it in, and restart the app:

```sh
cp .env.example .env
```

- **Describing circuits** needs an Anthropic API key.
- **Saving** needs PostgreSQL. With Docker installed, start the local database and create its tables:

  ```sh
  pnpm db:start
  pnpm db:migrate
  ```

Everything else works without them.

The AI has daily limits, also on your own computer: 10 requests for a guest and $0.25 in all. `.env.example` shows how to change them.

`pnpm storybook` shows each component on its own. `pnpm check` runs the type checker, linter and all tests. The browser tests need the local database to be running, and use a separate one inside it. Install [ngspice](https://ngspice.sourceforge.io) to include the tests that compare our results with it; without it, they are skipped.

`pnpm evaluate` sends test descriptions to the real AI and checks the circuits it returns. It costs a little money each time, so no other command runs it. `pnpm evaluate bridge` runs a single one, and `pnpm evaluate changes` only the requests to change a circuit.

## Run it on a server

The Docker image contains the built app. When it starts, it creates or updates the tables in its database.

```sh
docker build --tag tallcircuit:test .
pnpm test:image   # starts the image with a test database and tries the app
pnpm test:backup  # backs up a test database, restores it and compares the two
```

Settings are given to the running container, never to the build. `.env.example` describes all of them. A public server needs `APP_URL`, `BEHIND_PROXY=true`, `DATABASE_URL` and `BETTER_AUTH_SECRET`; `ANTHROPIC_API_KEY` turns on the live AI. The app must be reachable only through its reverse proxy.

`.github/workflows/release.yml` tests every change and publishes the image from the main branch.

## Licence

[MIT](LICENSE)
