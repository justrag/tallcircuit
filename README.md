# TallCircuit

Describe an electronic circuit in plain words, edit the diagram, and see every voltage, current and power.

**Status:** early. You can describe a circuit in words, draw one or open an example, then edit it, solve it and save it. You can also ask for changes in words and review each one before you accept it. Recorded examples show this without an API key. It is not online yet. See [SPEC.md](SPEC.md) for the plan.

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
