# TallCircuit

Describe an electronic circuit in plain words, edit the diagram, and see every voltage, current and power.

**Status:** early. The app draws five fixed circuits, and the solver works but is not connected to the screen yet. See [SPEC.md](SPEC.md) for the plan.

## Run it

Needs Node 24 and pnpm 11.

```sh
pnpm install
pnpm dev
```

`pnpm check` runs the type checker, linter and tests. Install [ngspice](https://ngspice.sourceforge.io) to include the tests that compare our results with it; without it, they are skipped.
