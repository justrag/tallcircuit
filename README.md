# TallCircuit

Describe an electronic circuit in plain words, edit the diagram, and see every voltage, current and power.

**Status:** early. You can draw a circuit or open an example, edit it and solve it. Describing a circuit in words does not work yet. See [SPEC.md](SPEC.md) for the plan.

## Run it

Needs Node 24 and pnpm 11.

```sh
pnpm install
pnpm exec playwright install chromium # only for tests
pnpm dev
```

`pnpm storybook` shows each component on its own. `pnpm check` runs the type checker, linter and all tests. Install [ngspice](https://ngspice.sourceforge.io) to include the tests that compare our results with it; without it, they are skipped.
