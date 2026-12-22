import { terminalsOnNet, type Circuit, type Component, type ComponentId, type NetId, type Terminal } from './circuit'
import { GRID, placedTerminals, snap, symbolBox, terminalPoint, type CircuitDocument, type PlacedPart } from './document'
import { finish, moveParts } from './edit'
import { boxesOverlap, crossesBox, samePoint, segmentsOf, withMargin, type Point, type Segment } from './geometry'

const clamp = (value: number, p: number, q: number) => Math.min(Math.max(value, Math.min(p, q)), Math.max(p, q))
const nearestOn = ([p, q]: Segment, { x, y }: Point): Point => ({ x: clamp(x, p.x, q.x), y: clamp(y, p.y, q.y) })
const distance = (p: Point, q: Point) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y)
const keyOf = ({ x, y }: Point) => `${x},${y}`

/** The wires of a net, cut at every corner, join and terminal, so that each piece has nothing between its ends. */
const piecesOf = ({ placement }: CircuitDocument, netId: NetId): readonly Segment[] => {
  const segments = (placement.wires[netId] ?? []).flatMap(({ points }) => segmentsOf(points))
  const corners = segments.flat()
  const pieces = segments.flatMap((segment) => {
    const [start] = segment
    const along = corners
      .filter((corner) => samePoint(nearestOn(segment, corner), corner))
      .toSorted((p, q) => distance(start, p) - distance(start, q))
    return segmentsOf(along).filter(([p, q]) => !samePoint(p, q))
  })
  // Wires of one net can run along each other, so the same piece can appear more than once.
  return [...new Map(pieces.map((piece) => [piece.map(keyOf).sort().join(' '), piece])).values()]
}

/** Every point that can be reached from a point along these pieces. */
const reachable = (pieces: readonly Segment[], reached: ReadonlySet<string>): ReadonlySet<string> => {
  const next = new Set([
    ...reached,
    ...pieces.filter((piece) => piece.some((end) => reached.has(keyOf(end)))).flatMap((piece) => piece.map(keyOf)),
  ])
  return next.size === reached.size ? reached : reachable(pieces, next)
}

type Cut = {
  readonly netId: NetId
  readonly piece: Segment
  /** Terminals still joined to the first and second end of the piece once it is removed. */
  readonly sides: readonly [readonly Terminal[], readonly Terminal[]]
}

const cutAt = (document: CircuitDocument, netId: NetId, piece: Segment): Cut | undefined => {
  const rest = piecesOf(document, netId).filter(([p, q]) => !(piece.some((end) => samePoint(end, p)) && piece.some((end) => samePoint(end, q))))
  const first = reachable(rest, new Set([keyOf(piece[0])]))
  const terminals = placedTerminals(document, netId)
  const sides = [
    terminals.filter(({ point }) => first.has(keyOf(point))),
    terminals.filter(({ point }) => !first.has(keyOf(point))),
  ] as const
  return sides.every((side) => side.length > 0) ? { netId, piece, sides } : undefined
}

/** The cut for the wire nearest the middle of a part, out of the wires the part covers. */
const cutUnder = (document: CircuitDocument, part: PlacedPart): Cut | undefined => {
  const away = ({ piece }: { piece: Segment }) => distance(nearestOn(piece, part), part)
  const [nearest] = document.circuit.nets
    .flatMap(({ id }) => piecesOf(document, id).map((piece) => ({ netId: id, piece })))
    .filter(({ piece }) => crossesBox(piece, symbolBox(part)))
    .toSorted((p, q) => away(p) - away(q))
  return nearest && cutAt(document, nearest.netId, nearest.piece)
}

/** Lines a part up with a wire, sliding along it if another part is in the way. */
const placeOn = ({ placement }: CircuitDocument, id: ComponentId, part: PlacedPart, [p, q]: Segment): PlacedPart => {
  const isVertical = p.x === q.x
  const isAligned = (part.rotation % 180 === 0) === isVertical
  const aligned: PlacedPart = {
    ...nearestOn([p, q], { x: snap(part.x), y: snap(part.y) }),
    rotation: isAligned ? part.rotation : isVertical ? 0 : 270,
  }
  const others = Object.entries(placement.parts).filter(([other]) => other !== id).map(([, other]) => symbolBox(other))
  const isClear = (spot: PlacedPart) => !others.some((box) => boxesOverlap(box, withMargin(symbolBox(spot), GRID)))
  const steps = Array.from({ length: Math.floor(distance(p, q) / GRID) + 1 }, (_, step) => step * GRID)
  const spots = steps
    .map((step): PlacedPart => ({
      ...aligned,
      x: p.x + Math.sign(q.x - p.x) * step,
      y: p.y + Math.sign(q.y - p.y) * step,
    }))
    .toSorted((m, n) => distance(m, aligned) - distance(n, aligned))
  return [aligned, ...spots].find(isClear) ?? aligned
}

const isLoose = (circuit: Circuit, { terminals }: Component) =>
  Object.values(terminals).every((netId) => terminalsOnNet(circuit, netId).length === 1)

/** Cuts the wire and joins its two ends to the two ends of the part. */
const insert = (document: CircuitDocument, part: Component, spot: PlacedPart, { netId, piece, sides }: Cut): CircuitDocument => {
  const placed = placeOn(document, part.id, spot, piece)
  const [a, b] = [terminalPoint(placed, 'a'), terminalPoint(placed, 'b')]
  const isAFirst = distance(a, piece[0]) - distance(b, piece[0]) < distance(a, piece[1]) - distance(b, piece[1])
  // One side keeps its net. The other moves to the net of the part's second end, which had nothing else on it.
  const moved = isAFirst ? part.terminals.b : part.terminals.a
  const terminals = isAFirst ? { a: netId, b: moved } : { a: moved, b: netId }
  const isMoved = (componentId: ComponentId, terminal: 'a' | 'b') =>
    sides[1].some((other) => other.componentId === componentId && other.terminal === terminal)
  const components = document.circuit.components.map((component) =>
    component.id === part.id
      ? { ...component, terminals }
      : {
          ...component,
          terminals: {
            a: isMoved(component.id, 'a') ? moved : component.terminals.a,
            b: isMoved(component.id, 'b') ? moved : component.terminals.b,
          },
        },
  )
  return finish({
    circuit: { ...document.circuit, components },
    placement: {
      parts: { ...document.placement.parts, [part.id]: placed },
      wires: Object.fromEntries(Object.entries(document.placement.wires).filter(([id]) => id !== netId)),
    },
  })
}

/** Moves parts. A single unconnected part that lands on a wire is inserted into it. */
export const dropParts = (document: CircuitDocument, moves: ReadonlyMap<ComponentId, Point>): CircuitDocument => {
  const [move, ...others] = moves
  const part = document.circuit.components.find(({ id }) => id === move?.[0])
  const old = part && document.placement.parts[part.id]
  if (!move || !old || others.length > 0 || !isLoose(document.circuit, part)) return moveParts(document, moves)
  const spot = { ...old, x: snap(move[1].x), y: snap(move[1].y) }
  const cut = cutUnder(document, spot)
  return cut ? insert(document, part, spot, cut) : moveParts(document, moves)
}
