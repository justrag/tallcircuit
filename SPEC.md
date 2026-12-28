# TallCircuit: specification

Status: steps 1 to 7 of the build order are complete. The app is online at https://tallcircuit.justrag.dev.

## 1. Summary

TallCircuit turns a plain-language description of an electronic circuit into an editable diagram, then calculates what happens in it.

1. **Describe** the circuit in words.
2. **Edit** the diagram the AI produces.
3. **Solve** it to see every voltage, current and power.
4. **Ask for changes** and review them on the diagram before accepting.

**Principle:** the AI translates, the solver calculates, the person decides.

### Goals

- A visitor gets from a sentence to a solved circuit without signing up.
- The diagram is a real editor, not a picture.
- Results are correct for any supported circuit, and checked against an independent simulator.
- AI changes are visible, optional and undoable.
- The public demo has a capped running cost.

### Supported parts

DC circuits only, with any number of each part up to the limit in section 4.3.

| Part | What the user sets | Treated as |
|---|---|---|
| Battery | Voltage | Ideal voltage source |
| Resistor | Resistance | Fixed resistance |
| Lamp | Rated voltage and power | Fixed resistance; glows according to its power |
| Switch | Open or closed | No connection when open, ideal wire when closed |

Wires and junctions connect the parts and have no resistance. Parts can be connected in any arrangement, not only in series and parallel.

### Out of scope

- AC, capacitors, inductors, diodes, LEDs, transistors
- Choosing component values to reach a goal ("make the current 20 mA")
- Circuit-board layout, real part catalogues
- Sharing, teams, real-time collaboration
- Editing on small screens, which can view and solve only

The app is for learning and demonstration, and says so.

## 2. Worked examples

These are test fixtures. Values are rounded for display.

### 2.1 Series and parallel

> "A 9 V battery, a 100 ohm resistor, then 220 ohm and 330 ohm in parallel."

| Part | Voltage | Current | Power |
|---|---:|---:|---:|
| R1, 100 Ω | 3.879 V | 38.79 mA | 150.5 mW |
| R2, 220 Ω | 5.121 V | 23.28 mA | 119.2 mW |
| R3, 330 Ω | 5.121 V | 15.52 mA | 79.5 mW |
| Battery supplies | 9 V | 38.79 mA | 349.1 mW |

### 2.2 Follow-up change

Starting from example 2.1:

> "Put a switch in the 330 ohm branch and make the battery 12 V."

The review shows one changed value, one new part and the affected wires. With both changes accepted:

| Part | Switch closed | Switch open |
|---|---:|---:|
| R1, 100 Ω | 5.172 V, 51.72 mA | 3.750 V, 37.50 mA |
| R2, 220 Ω | 6.828 V, 31.03 mA | 8.250 V, 37.50 mA |
| R3, 330 Ω | 6.828 V, 20.69 mA | 0 V, 0 mA |
| Battery supplies | 620.7 mW | 450.0 mW |

Opening the switch turns off R3 but **raises** the current through R2, even though the battery supplies less. The switch is there to show effects like this, not only to turn a circuit off.

### 2.3 Bridge

Series and parallel rules cannot solve this one. The battery is 10 V; P is its positive side and N its negative side.

| Part | Between | Voltage | Current |
|---|---|---:|---:|
| R1, 100 Ω | P – A | 4.130 V | 41.30 mA |
| R2, 200 Ω | P – B | 5.217 V | 26.09 mA |
| R3, 300 Ω | A – N | 5.870 V | 19.57 mA |
| R4, 100 Ω | B – N | 4.783 V | 47.83 mA |
| R5, 50 Ω | A – B | 1.087 V | 21.74 mA |

### 2.4 Lamps and a bypass switch

> "A 12 V battery and two 12 V, 6 W lamps in series, with a switch across the second lamp."

Each lamp is 24 Ω.

| Part | Switch open | Switch closed |
|---|---:|---:|
| Lamp 1 | 6 V, 1.5 W, 25% glow | 12 V, 6 W, 100% glow |
| Lamp 2 | 6 V, 1.5 W, 25% glow | 0 V, 0 W, off |
| Battery supplies | 250 mA | 500 mA |

## 3. User experience

### 3.1 First visit

The landing page has a prompt box and a few example descriptions. Submitting opens the editor.

Recorded examples play real answers from Haiku without calling the AI. They are marked as recorded and say when. One of them continues with a change to review, as long as the user has not altered the circuit it belongs to. Any other message goes to the live AI.

### 3.2 Creating a circuit

- The user describes the circuit in a box on the landing page or below an empty canvas. The drawing is locked while the AI works, and the user can stop it.
- The circuit opens as an **unsaved draft**, and generating it is a single undo step.
- If a value is missing, the AI picks a sensible one and marks it **assumed**. The mark stays until the user edits or confirms the value.
- If a lamp is described only by its resistance, the AI asks for its rated voltage and power.
- If the description is contradictory or its connections are unclear, the AI asks a question instead.
- If it needs an unsupported part, the AI says which one and does not silently replace it.

### 3.3 Editing

- Add, move, rotate, connect, rename and delete parts.
- Edit values with units and prefixes: `4.7k`, `220 ohm`, `1.5 V`. Edit in the table, or double-click a value on the diagram.
- Everything can be typed on an ordinary keyboard. The app displays Ω and also accepts it, but its hints and sample descriptions use “ohm” and “k”. A value field shows what to type while it is being edited.
- The results table is also the properties panel. Selecting a part selects its row, and the other way round.
- Open and close switches by clicking them.
- Undo/redo, multi-select, keyboard shortcuts.
- New parts appear unconnected, clear of everything else. Drag between two ends to connect them, or drag an unconnected part onto a wire to insert it there. A hint explains this while any end is unconnected.
- **Connections**, below the table, says what each end is connected to, and connects or disconnects it without dragging. The C key goes there. Ends are named by where they are drawn, such as “R1, top end”, and a battery's by its poles.
- A wire moves aside if the end of an unrelated part lands on it, so nothing looks connected unless it is.
- **Tidy up** re-runs automatic layout. Nothing else moves parts the user has placed.
- Incomplete circuits stay editable.
- On a phone, the user can view and solve a circuit and use its switches, but not edit it.

### 3.4 Solving

- **Solve** calculates the circuit and shows results on the diagram and in a table.
- The table lists resistance, voltage, current and power for each part, plus total resistance seen by the battery when there is exactly one.
- Arrows show current direction.
- Lamps glow according to **actual power ÷ rated power**, also shown as a percentage. The glow stops growing at 100%; above that, the lamp shows an "over its rating" warning. This illustrates brightness and is not a physical light calculation, which the UI notes.
- Lamps show no glow while results are out of date.
- Editing the circuit marks results as out of date until it is solved again. Toggling a switch after a successful solve recalculates immediately.
- Errors name the parts involved: "The battery is short-circuited through S1."

### 3.5 Reviewing AI changes

Follow-up requests to a non-empty circuit produce a review, not an immediate edit.

- Added, removed and changed parts are marked by icon and label as well as colour. New wires are thicker. A part that replaces another takes its place and says so; other new parts go near what they connect to. Parts that stay do not move.
- A list shows each change with old and new values. It is built from the changes themselves; the AI's explanation is shown separately.
- Each decision has one checkbox. Changes that depend on each other share it, with a note saying why: without the others, a wire would lead nowhere or two parts would have the same name.
- The diagram follows the checkboxes at once. **Cancel** leaves the circuit as it was.
- Accepting applies the selection to the draft as one undo step.
- The canvas is read-only from sending the request until the review is finished or cancelled, so a proposal can never be out of date.

### 3.6 Saving and history

- **Save** creates a numbered revision, shown to users as a version. Nothing from the AI is saved without it.
- The first save or the first AI request creates a guest account, if there is none. Drawing, solving, examples and recordings create nothing on the server.
- The project list and the history page let users rename, delete, view and restore.
- The unsaved draft is also kept in browser storage, with the revision it is based on, to survive a reload.
- The conversation with the AI is saved with the project on **Save** and deleted with it. A change to the conversation alone does not count as an unsaved change.
- Two revisions can be compared in the same diff view. Restoring one creates a new revision.
- If another tab saved first, the user can save as a new project or discard their draft.

### 3.7 Export

Download as a SPICE netlist or as TallCircuit JSON.

## 4. Circuit model

### 4.1 Structure

A circuit describes **connections**. Where things are drawn is stored separately.

```ts
type Circuit = {
  schemaVersion: 1
  components: Component[]
  nets: { id: NetId; name?: string }[]
}

type Component = {
  id: ComponentId
  name: string                       // "R1"; unique within the circuit
  terminals: { a: NetId; b: NetId }  // battery: a is positive
  assumed?: boolean
} & (
  | { kind: 'battery'; volts: number }
  | { kind: 'resistor'; ohms: number }
  | { kind: 'lamp'; ratedVolts: number; ratedWatts: number }
  | { kind: 'switch'; closed: boolean }
)

type Placement = {
  parts: Record<ComponentId, { x: number; y: number; rotation: 0 | 90 | 180 | 270 }>
  wires: Record<NetId, { from: Terminal; points: Point[] }[]>
}
```

A **net** is a set of terminals joined by wire. Everything on a net is at the same voltage.

This model was chosen over storing SPICE text because it can be validated and diffed directly. SPICE is an export format. Mermaid has no built-in circuit diagram type.

### 4.2 Wires on the canvas

Nets decide what is connected. The placement stores only the path of each wire:

- Two terminals: one wire.
- Three or more: a wire from each terminal, with a dot wherever three or more wires meet.
- One terminal: a visible loose end.

A stored path is kept while it still reaches its terminals and avoids every part; otherwise it is drawn again. Drawing a wire merges two nets. Deleting one splits its terminal off into a new net.

### 4.3 Rules

- Resistance, including that of lamps, is from 0.1 Ω to 100 MΩ. Battery and lamp voltages are from 1 mV to 1 kV.
- A lamp is treated as a fixed resistor of (rated voltage)² / rated power. Real lamp resistance changes with temperature; the UI notes this.
- At most 100 components.
- Names are limited to 30 characters and cannot contain control characters such as line breaks.

### 4.4 Changes

```ts
type Change = { id: string; componentId: ComponentId } & (
  | { kind: 'add'; component: Component }
  | { kind: 'remove'; component: Component }
  | { kind: 'update'; before: Properties; after: Properties }
  | { kind: 'rewire'; before: Terminals; after: Terminals }
)
```

`Properties` means values, name and switch state, not connections.

Pure functions, shared by browser and server:

- `align(before, after, partBefore)` → `after` with the IDs of `before`, and nets paired by the ends they share
- `diff(before, after)` → changes, for circuits that share IDs
- `groupChanges(before, changes)` → groups that can be accepted separately
- `applyChanges(circuit, changes)` → circuit
- `validate(circuit)` → problems
- `solve(circuit)` → results or errors
- `toSpice(circuit)` → text

Applying every change from `diff(a, b)` to `a` must give a circuit equivalent to `b`. Applying any choice of groups must give a valid circuit, with no loose end that neither circuit had.

## 5. Solver

### 5.1 Method

**Modified nodal analysis**, which works for any connected arrangement of the supported parts:

1. Leave out open switches.
2. Split the circuit into connected groups and pick one net in each as 0 V: a battery's negative side if there is one.
3. For every other net, write Kirchhoff's current law: the currents flowing out add up to zero.
4. For every battery and closed switch, add its current as an unknown and fix the voltage across it (0 V for a switch).
5. Solve the linear equations by Gauss–Jordan elimination with partial pivoting.
6. Calculate each part's results from the net voltages.

| Result | Equation |
|---|---|
| Voltage across a part | V = V_a − V_b |
| Current, resistor or lamp | I = V / R |
| Power, resistor or lamp | P = V · I |
| Lamp glow | P / P_rated |
| Total resistance, single battery | R_total = V_battery / I_battery |

If the battery supplies no current, total resistance is shown as "open circuit".

### 5.2 Assumptions

Constant DC. Batteries, wires and switches are ideal, with no internal resistance. Resistance does not change with temperature.

### 5.3 Situations to handle

| Situation | Result |
|---|---|
| Battery terminals joined by wire or closed switches | Error: short circuit |
| Ideal batteries in parallel with different voltages | Error: conflicting sources |
| Loop made only of batteries and closed switches with no unique answer | Error: current cannot be determined |
| Part with a loose end | Solved, with zero current and a warning |
| Voltage across an open switch between separate groups | "Undefined", not zero |
| No battery | Solved, all zero, with a notice |

Detect these from the circuit structure where possible, so the message can name parts. A near-singular matrix is the fallback. Never show `NaN` or infinity.

### 5.4 Checks after every solve

- Currents at every net add up to zero.
- Power supplied equals power used. A battery being charged counts as using power.

Both use a relative tolerance, plus an allowance for rounding. The allowance matters when batteries almost cancel out, because every current is then tiny. A failure is reported as an internal error, not shown as a result.

## 6. Rendering

| Job | Tool |
|---|---|
| Canvas: pan, zoom, drag, select, connect | React Flow 12 (`@xyflow/react`) |
| Part symbols | SVG React components used as custom nodes |
| Wires | Custom right-angled edges |
| Automatic positions and wire routes | `elkjs`, in a web worker, loaded when first needed |

`elkjs` receives part sizes, terminals as fixed ports, and connections. It returns coordinates and draws nothing. Its wire routes are used until a connected part moves. The app's own router then redraws the affected wires. It tries simple right-angled routes and picks the cheapest, where passing through parts, labels or other wires costs most.

A label is right of an upright part and below one lying on its side. It moves to the opposite side when it would otherwise cover another label, a part or a wire.

Parts added by an accepted change are placed near what they connect to; existing parts stay put.

Parts are drawn vertically, with the positive side of the first battery at the top, so current generally flows down the page. The first battery is on the left and other parts keep the order in which they were described.

The light theme looks like a squared school notebook with blue ink, and the dark theme like a green chalkboard. Yellow is used only for lit lamps.

Automated tests check every example circuit: no overlapping parts, no wires through parts, no wires of different nets drawn on top of each other, and every terminal connected.

## 7. AI

### 7.1 Role

The AI converts language into parts and connections. It does not calculate results, choose coordinates or save anything.

| Tool | Used when | Effect |
|---|---|---|
| `create_circuit` | The draft is empty | Returns a circuit, opened as a draft |
| `propose_changes` | The draft has parts | Returns the edited circuit; the app calculates the diff for review |

- Inputs are checked with zod, then by `validate`. Errors go back to the model so it can correct itself, within a step limit.
- In tool input, parts and nets are referred to by name. The server assigns IDs and keeps those of existing parts.
- Tool choice is `auto`, because Claude Sonnet 5.6 rejects forced tool calls. A reply without a tool call is shown as a question or explanation.
- Text and progress stream to the chat, and the request can be cancelled.

### 7.2 Model

Claude Haiku 5.5 (`claude-haiku-5-5`), set by `AI_MODEL`. Move to Claude Sonnet 5.6 (`claude-sonnet-5-6`), at 20 times the token price, only if the evaluation shows a need.

### 7.3 Limits

All of these count over the last 24 hours. The daily numbers can be changed in the settings.

| Limit | Value |
|---|---|
| Message length | 2,000 characters |
| Model steps per request | 4 |
| Requests at once per user | 1 |
| Guest requests per day | 10 |
| Signed-in requests per day | 40 |
| Requests per IP address per day | 40 |
| New guest accounts per IP address per day | 20 |
| Newest conversation sent | 20 messages, 12,000 characters |
| Circuit sent | 20,000 characters as text |
| Time per request | 2 minutes |
| Whole-site spend per day | $0.25 |

- The most a request can cost, about $0.036, is reserved before the call and corrected afterwards. Checking and reserving happen under one database lock, so parallel requests cannot pass a limit together.
- Output tokens per step are capped.
- A request the provider refuses costs nothing and does not count. One that is cancelled is charged an estimate on the high side, because the provider reports usage only at the end of a step.
- Deleting an account does not free what it spent.
- A server without a database has no way to count, so it has no live AI.
- The Anthropic account has a small prepaid balance with auto-reload off.
- Over the limit, live AI is switched off with an explanation. Recorded examples, editing and solving keep working.

At $0.10 per million input tokens and $0.50 per million output tokens, creating a circuit costs about $0.0007 (measured with Haiku 5.5: on average 4,700 tokens in and 500 out). Changing a circuit of five parts costs about $0.0008 (5,900 in and 450 out), because the circuit is sent too. That is roughly 300 requests a day within the cap.

### 7.4 Evaluation

Twenty prompts with expected outcomes: simple and nested circuits, the bridge, follow-up edits, missing values, contradictions and unsupported parts.

Circuits are compared by **parts, values and connections**, ignoring IDs, names, positions and which way round a resistor is. This is a graph-matching check and needs no human or AI judge.

The evaluation calls the paid API, so it is run by hand with `pnpm evaluate`. Automatic tests use a fake model and recorded Haiku answers instead. Record pass rate, steps, tokens and time per model. Haiku stays if it passes at least 18 of 20 and gets examples 2.1 and 2.2 right five times out of five.

## 8. Architecture

### 8.1 Stack

| Area | Choice |
|---|---|
| Framework | TanStack Start, React, TypeScript (strict) |
| Client state | zustand |
| Tables | TanStack Table |
| Validation | zod |
| Database | PostgreSQL, Drizzle |
| Auth | Better Auth |
| AI | Vercel AI SDK with `@ai-sdk/anthropic` |
| Styling | Plain CSS with design tokens; dark and light themes |
| Component workshop | Storybook |
| Tests | Vitest, PGlite, Playwright |
| Tooling | pnpm, ESLint, GitHub Actions |

Pin versions at scaffolding, after checking current documentation.

### 8.2 Layout

A light hexagonal structure: business rules do not depend on the framework, database or AI provider.

```
src/
  domain/          # circuit, changes, validation, solver, units, SPICE
  application/     # use cases and ports
  adapters/        # drizzle/, the AI model
  server/          # config, wiring, auth, server functions
  routes/          # pages, loaders, HTTP endpoints
  features/        # React: canvas, chat, review, results, history
```

- `domain` imports from no other folder. `application` imports only `domain`.
- `routes` and `features` never import `adapters` or the server wiring.
- ESLint enforces these rules.
- Ports: `ProjectRepository`, `UsageRepository`. The solver is pure code and is called directly.
- Server functions validate input, identify the user, call a use case and map the result.
- React Flow types stay in `features/canvas`.

### 8.3 Routes

| Route | Purpose | Rendering |
|---|---|---|
| `/` | Prompt box and examples | Full SSR |
| `/edit` | Editor for an example, a recording or an empty circuit | Rendered in the browser |
| `/projects` | Project list, signing in and out | Full SSR |
| `/projects/$projectId` | Editor, chat, results | Data loaded on the server, canvas rendered in the browser |
| `/projects/$projectId/history` | Revisions and comparison | Full SSR, slower data streamed |
| `/api/chat` | AI responses | Server only |
| `/api/auth/callback/*` | The way back from GitHub or Google. The rest of Better Auth is not reachable from outside | Server only |
| `/api/health` | Health check | Server only |

Search params are validated and hold linkable view state, such as compared revisions and the selected part. Loaders can run in the browser, so they reach the database only through server functions. Every server function and endpoint checks ownership itself.

### 8.4 State and data

| State | Lives in |
|---|---|
| Saved projects and revisions | Postgres |
| Draft, undo history, open review | zustand, with the draft copied to browser storage |
| Linkable view state | URL |
| Results | Calculated in the browser, never saved |

The chat request carries the current draft, which the server validates like any other untrusted input.

Besides Better Auth's own tables:

| Table | Contents |
|---|---|
| `projects` | Owner, name, current revision |
| `revisions` | Project, number, circuit, placement, revision it was restored from, time |
| `chat_messages` | Project, position, role, text |
| `ai_requests` | User, hashed IP address, reserved or real cost, start and end |
| `new_guests` | Hashed IP address and time of each new guest account |

Revisions are never edited. Saving checks the expected current revision in the same transaction. A user can have 100 projects of 500 revisions, and 20 MB in all. Stored JSON is validated when read.

## 9. Security and privacy

### 9.1 Prompt injection

Assume the model can be manipulated, by chat text or by text inside a circuit such as a part name.

| Risk | Control |
|---|---|
| Unwanted changes | AI output only reaches a draft or a review; saving is a user action |
| Access to other projects | Tools accept no user or project IDs; the server takes them from the session and checks ownership |
| Invalid or extreme values | Schema and domain validation |
| Misleading explanation | The review list is built from the real changes |
| Use as a free chatbot | Limits in 7.3 |
| Hostile output | Plain text or sanitised Markdown; no raw HTML or remote images |
| Prompt leak | The system prompt contains no secrets |

Circuits are passed to the model as JSON labelled untrusted. This helps but is not a security boundary.

### 9.2 Accounts

- Guest access by default, using a cookie. Clearing it loses the guest's projects, so GitHub and Google sign-in are offered for keeping work. No passwords or email.
- Someone else's project looks the same as one that does not exist.
- When a guest signs in, their projects and usage move to the account before the guest user is deleted.
- A guest's session ends 30 days after their last visit. Nobody can open their projects from then on, so the guest and their data are deleted.
- Signing in is offered only for providers whose keys are set. The access tokens they return are not stored.
- A sign-in that fails or is refused changes nothing.

### 9.3 Secrets and personal data

- Server configuration is validated at startup. All mistakes are listed together, without their values, and the app does not start. Secrets never use the `VITE_` prefix, which would expose them to the browser.
- `.env` is ignored by Git; `.env.example` lists names only.
- Local and production use separate Anthropic keys and OAuth apps.
- IP addresses are stored as keyed hashes for 7 days. The forwarded address is trusted only from the reverse proxy, and an IPv6 network of 64 bits counts as one address.
- The chat states that messages and the circuit are sent to Anthropic.

## 10. Deployment

- One small Hetzner server (CX23 or CAX11) running Coolify, the app and Postgres.
- GitHub Actions tests, builds the image for the server's architecture and publishes it to GHCR. Coolify pulls it.
- Runtime secrets are set in Coolify, never as Docker build arguments.
- Each new version updates the database, then checks its own health, before it takes visitors. The version before it is still running at that moment, so a migration must not break it.
- When a version stops, it has 25 seconds to finish answers in progress.
- Postgres is not public. Backups go off the server daily, and a restore is tested before launch.
- Coolify uses two-factor sign-in; SSH accepts keys only.

## 11. Quality

| Level | Covers |
|---|---|
| Unit | Worked examples, every case in 5.3, units, validation, SPICE export |
| Component | Storybook stories run as browser tests, with automatic accessibility checks |
| Property-based | Random circuits obey the checks in 5.4; random edits leave every wire connected; diff and apply round-trip |
| Reference | A set of circuits exported to SPICE and compared with **ngspice** in CI |
| Integration | Repositories, simultaneous saves, guest sign-in, budget reservation |
| Release | The Docker image runs the whole app and keeps projects across a restart; a backup restores to the same data |
| Fake model | Invalid circuits, unknown parts, endless retries, no tool call, hostile names |
| End-to-end | Describe, edit, solve, review, save, restore; both themes |

CI never calls a paid model.

**Accessibility:** a component list and the results table give non-visual access to the circuit. Lamp state is given as text as well as glow. The Connections panel says what is joined to what. Drawing, solving and review work fully by keyboard. Contrast meets WCAG 2.2 AA.

**Performance:** dragging stays smooth with 100 parts on a typical laptop, confirmed by a recorded profile.

## 12. Build order

| Step | Delivers | Done when |
|---|---|---|
| 1. Layout test | Scaffold, symbols, five hard-coded circuits laid out by `elkjs`, including the bridge | The layout tests pass and each circuit is readable |
| 2. Solver | Circuit model, validation, solver, SPICE export | Worked examples and ngspice comparisons pass |
| 3. Editor | Editing, undo, results on the canvas and in the table, browser storage | Example 2.1 can be built by hand and solved |
| 4. AI creation | Chat endpoint, `create_circuit`, evaluation; local only | Creation prompts in the evaluation pass |
| 5. Accounts and saving | Postgres, guests, projects, revisions, viewing and restoring | Work is kept, and users cannot open each other's projects |
| 6. Review | `propose_changes`, diff view, partial acceptance, revision comparison, saved chat | Example 2.2 works, including accepting only one change |
| 7. Launch | Limits, recorded examples, sign-in, deployment, backups | The public demo is safe to leave unattended |
| 8. Finish | Accessibility, performance, README, video | A stranger completes the flow without help |

The live AI endpoint is not public before step 7. If scope must shrink, cut revision comparison, then rotation, then JSON export. Keep review.

## 13. Open decisions

| Question | Current choice |
|---|---|
| Missing values | Assume and mark, rather than ask |
| Canvas during AI requests and review | Read-only |
| Site-wide AI cap | $0.25 per day |
| Guest data retention | 30 days |
| Code licence | MIT |
