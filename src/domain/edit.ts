import type { Circuit, Component, ComponentId, NetId, PartKind, Terminal } from './circuit'
import { emptyDocument, GRID, labelBox, snap, symbolBox, type CircuitDocument, type PlacedPart, type Rotation } from './document'
import { boxesOverlap, crossesBox, segmentsOf, type Box, type Point } from './geometry'
import { updateWires } from './routing'

const PREFIX: Record<PartKind['kind'], string> = { battery: 'V', resistor: 'R', lamp: 'L', switch: 'S' }

const DEFAULTS: { readonly [Kind in PartKind['kind']]: Extract<PartKind, { kind: Kind }> } = {
  battery: { kind: 'battery', volts: 9 },
  resistor: { kind: 'resistor', ohms: 100 },
  lamp: { kind: 'lamp', ratedVolts: 12, ratedWatts: 6 },
  switch: { kind: 'switch', closed: false },
}

/** The first name or ID with this prefix, counting from 1, that is not taken. */
const firstFree = (prefix: string, taken: readonly string[], from = 1): string =>
  taken.includes(`${prefix}${from}`) ? firstFree(prefix, taken, from + 1) : `${prefix}${from}`

/** Drops nets that no longer join anything, then redraws wires that need it. */
const finish = (document: CircuitDocument): CircuitDocument => {
  const used = new Set(document.circuit.components.flatMap(({ terminals }) => [terminals.a, terminals.b]))
  const isTidy = document.circuit.nets.every(({ id }) => used.has(id))
  const circuit = isTidy
    ? document.circuit
    : { ...document.circuit, nets: document.circuit.nets.filter(({ id }) => used.has(id)) }
  return updateWires({ ...document, circuit })
}

const withComponents = (circuit: Circuit, change: (component: Component) => Component): Circuit => ({
  ...circuit,
  components: circuit.components.map(change),
})

const withMargin = ({ x, y, width, height }: Box, margin: number): Box => ({
  x: x - margin,
  y: y - margin,
  width: width + 2 * margin,
  height: height + 2 * margin,
})

/** True if a part here would keep a clear gap around it, so it cannot look connected to anything. */
const isFree = ({ placement }: CircuitDocument, spot: PlacedPart): boolean => {
  const needed = [symbolBox(spot), labelBox(spot)].map((box) => withMargin(box, GRID))
  const taken = Object.values(placement.parts).flatMap((part) => [symbolBox(part), labelBox(part)])
  const wires = Object.values(placement.wires).flatMap((branches) => branches.flatMap(({ points }) => segmentsOf(points)))
  return needed.every(
    (area) => !taken.some((box) => boxesOverlap(box, area)) && !wires.some((segment) => crossesBox(segment, area)),
  )
}

/** The nearest free place for a new part, searching outwards in rings. */
const freeSpot = (document: CircuitDocument, near: Point, ring = 0): PlacedPart => {
  const step = 4 * GRID
  const offsets = Array.from({ length: 2 * ring + 1 }, (_, index) => (index - ring) * step)
  const spot = offsets
    .flatMap((x) => offsets.map((y) => ({ x, y })))
    .filter(({ x, y }) => Math.max(Math.abs(x), Math.abs(y)) === ring * step)
    .map(({ x, y }): PlacedPart => ({ x: snap(near.x) + x, y: snap(near.y) + y, rotation: 0 }))
    .find((candidate) => isFree(document, candidate))
  return spot ?? freeSpot(document, near, ring + 1)
}

export const addPart = (
  document: CircuitDocument,
  kind: PartKind['kind'],
  near: Point,
): { readonly document: CircuitDocument; readonly id: ComponentId } => {
  const { components, nets } = document.circuit
  const id = firstFree('part-', components.map((part) => part.id))
  const name = firstFree(PREFIX[kind], components.map((part) => part.name))
  const a = firstFree('net-', nets.map((net) => net.id))
  const b = firstFree('net-', [...nets.map((net) => net.id), a])
  return {
    id,
    document: finish({
      circuit: {
        ...document.circuit,
        components: [...components, { id, name, terminals: { a, b }, ...DEFAULTS[kind] }],
        nets: [...nets, { id: a }, { id: b }],
      },
      placement: {
        ...document.placement,
        parts: { ...document.placement.parts, [id]: freeSpot(document, near) },
      },
    }),
  }
}

export const removeParts = (document: CircuitDocument, ids: readonly ComponentId[]): CircuitDocument =>
  finish({
    circuit: { ...document.circuit, components: document.circuit.components.filter(({ id }) => !ids.includes(id)) },
    placement: {
      ...document.placement,
      parts: Object.fromEntries(Object.entries(document.placement.parts).filter(([id]) => !ids.includes(id))),
    },
  })

export const moveParts = (document: CircuitDocument, moves: ReadonlyMap<ComponentId, Point>): CircuitDocument =>
  finish({
    ...document,
    placement: {
      ...document.placement,
      parts: Object.fromEntries(
        Object.entries(document.placement.parts).map(([id, part]) => {
          const to = moves.get(id)
          return [id, to ? { ...part, x: snap(to.x), y: snap(to.y) } : part]
        }),
      ),
    },
  })

export const rotateParts = (document: CircuitDocument, ids: readonly ComponentId[]): CircuitDocument =>
  finish({
    ...document,
    placement: {
      ...document.placement,
      parts: Object.fromEntries(
        Object.entries(document.placement.parts).map(([id, part]) => [
          id,
          ids.includes(id) ? { ...part, rotation: ((part.rotation + 90) % 360) as Rotation } : part,
        ]),
      ),
    },
  })

const netOf = (circuit: Circuit, { componentId, terminal }: Terminal): NetId | undefined =>
  circuit.components.find(({ id }) => id === componentId)?.terminals[terminal]

/** Draws a wire between two terminals, which joins their nets into one. */
export const connect = (document: CircuitDocument, from: Terminal, to: Terminal): CircuitDocument => {
  const kept = netOf(document.circuit, from)
  const absorbed = netOf(document.circuit, to)
  if (kept === undefined || absorbed === undefined || kept === absorbed) return document
  const rename = (net: NetId) => (net === absorbed ? kept : net)
  return finish({
    ...document,
    circuit: withComponents(document.circuit, (part) => ({
      ...part,
      terminals: { a: rename(part.terminals.a), b: rename(part.terminals.b) },
    })),
  })
}

/** Removes the wire at one terminal, which gives that terminal a net of its own. */
export const disconnect = (document: CircuitDocument, from: Terminal): CircuitDocument => {
  const net = firstFree('net-', document.circuit.nets.map(({ id }) => id))
  const circuit = withComponents(document.circuit, (part) =>
    part.id === from.componentId ? { ...part, terminals: { ...part.terminals, [from.terminal]: net } } : part,
  )
  return finish({ ...document, circuit: { ...circuit, nets: [...circuit.nets, { id: net }] } })
}

/** Changes a part's value. Editing a value also confirms it, so it is no longer marked as assumed. */
export const setValue = (document: CircuitDocument, id: ComponentId, value: PartKind): CircuitDocument => ({
  ...document,
  circuit: withComponents(document.circuit, (part) =>
    part.id === id ? { id: part.id, name: part.name, terminals: part.terminals, ...value } : part,
  ),
})

export const renamePart = (document: CircuitDocument, id: ComponentId, name: string): CircuitDocument => ({
  ...document,
  circuit: withComponents(document.circuit, (part) => (part.id === id ? { ...part, name } : part)),
})

/** Builds a document by placing parts, for circuits that already have positions. */
export const documentFrom = (circuit: Circuit, parts: Readonly<Record<ComponentId, PlacedPart>>): CircuitDocument =>
  finish({ circuit, placement: { ...emptyDocument.placement, parts } })
