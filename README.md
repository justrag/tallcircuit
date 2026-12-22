# TallCircuit

Describe an electronic circuit in plain words, edit the diagram, and see every voltage, current and power.

**Status:** early. You can describe a circuit in words, draw one or open an example, then edit it, solve it and save it. You can also ask for changes in words and review each one before you accept it. It is not online yet. See [SPEC.md](SPEC.md) for the plan.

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

`pnpm storybook` shows each component on its own. `pnpm check` runs the type checker, linter and all tests. The browser tests need the local database to be running, and use a separate one inside it. Install [ngspice](https://ngspice.sourceforge.io) to include the tests that compare our results with it; without it, they are skipped.

`pnpm evaluate` sends test descriptions to the real AI and checks the circuits it returns. It costs a little money each time, so no other command runs it. `pnpm evaluate bridge` runs a single one, and `pnpm evaluate changes` only the requests to change a circuit.
