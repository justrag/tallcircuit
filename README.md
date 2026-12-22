# TallCircuit

Describe an electronic circuit in plain words, edit the diagram, and see every voltage, current and power.

**Status:** early. You can describe a circuit in words, draw one or open an example, then edit it and solve it. Changing a circuit by describing the change does not work yet. See [SPEC.md](SPEC.md) for the plan.

## Run it

Needs Node 24 and pnpm 11.

```sh
pnpm install
pnpm exec playwright install chromium # only for tests
pnpm dev
```

Describing circuits needs an Anthropic API key. Copy the example settings file, put your key in `.env`, which Git ignores, and restart the app:

```sh
cp .env.example .env
```

Everything else works without a key.

`pnpm storybook` shows each component on its own. `pnpm check` runs the type checker, linter and all tests. Install [ngspice](https://ngspice.sourceforge.io) to include the tests that compare our results with it; without it, they are skipped.

`pnpm evaluate` sends test descriptions to the real AI and checks the circuits it returns. It costs a little money each time, so no other command runs it. `pnpm evaluate bridge` runs a single one.
