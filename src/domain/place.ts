import type { Circuit, Component, ComponentId, NetId } from './circuit'
import { GRID, labelBox, symbolBox, terminalPoint, type CircuitDocument, type PlacedPart, type Rotation } from './document'
import { finish, freeSpot } from './edit'
import { boxesOverlap, crossesBox, segmentsOf, withMargin, type Point } from './geometry'

type Places = Readonly<Record<ComponentId, PlacedPart>>

const ENDS = ['a', 'b'] as const
/** How far from the ends it connects to a new part may be placed, in grid squares. */
const REACH = 14
const OFFSETS = Array.from({ length: 2 * REACH + 1 }, (_, index) => (index - REACH) * GRID)
/** Upright parts are preferred, with the first end at the top. */
const TURN_COST: Readonly<Record<Rotation, number>> = { 0: 0, 180: GRID, 270: 3 * GRID, 90: 4 * GRID }
const ROTATIONS: readonly Rotation[] = [0, 180, 270, 90]
/** Each wire under a new part has to be moved out of its way. */
const WIRE_COST = 6 * GRID

const distance = (p: Point, q: Point) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y)

/** The ends of placed parts that are on a net. */
const endsOn = (circuit: Circuit, places: Places, net: NetId): readonly Point[] =>
  circuit.components.flatMap((part) => {
    const place = places[part.id]
    return place ? ENDS.filter((end) => part.terminals[end] === net).map((end) => terminalPoint(place, end)) : []
  })

const bestSpot = (before: CircuitDocument, circuit: Circuit, places: Places, part: Component): PlacedPart => {
  const targets = { a: endsOn(circuit, places, part.terminals.a), b: endsOn(circuit, places, part.terminals.b) }
  const anchors = [...targets.a, ...targets.b]
  const taken = Object.values(places).flatMap((place) => [symbolBox(place), labelBox(place)])
  const wires = Object.values(before.placement.wires).flatMap((branches) => branches.flatMap(({ points }) => segmentsOf(points)))
  const isFree = (spot: PlacedPart) => {
    const needed = [symbolBox(spot), labelBox(spot)].map((box) => withMargin(box, GRID))
    return !needed.some((area) => taken.some((box) => boxesOverlap(box, area)))
  }
  const costOf = (spot: PlacedPart) => {
    const lengths = ENDS.map((end) => (targets[end].length === 0 ? 0 : Math.min(...targets[end].map((point) => distance(terminalPoint(spot, end), point)))))
    const crossed = wires.filter((segment) => crossesBox(segment, symbolBox(spot))).length
    return lengths.reduce((sum, length) => sum + length, 0) + TURN_COST[spot.rotation] + crossed * WIRE_COST
  }
  const spots = new Map(
    anchors.flatMap(({ x, y }) => OFFSETS.flatMap((dx) => OFFSETS.flatMap((dy) => ROTATIONS.map((rotation): readonly [string, PlacedPart] => {
      const spot = { x: x + dx, y: y + dy, rotation }
      return [`${spot.x},${spot.y},${rotation}`, spot]
    })))))
  // The cheapest spots come first, so few of them need the slower check for free space.
  const found = [...spots.values()]
    .map((spot) => ({ spot, cost: costOf(spot) }))
    .toSorted((p, q) => p.cost - q.cost)
    .find(({ spot }) => isFree(spot))
  return found?.spot ?? freeSpot({ ...before, placement: { ...before.placement, parts: places } }, anchors[0] ?? { x: 0, y: 0 })
}

const joinSameNets = (p: Component, q: Component) => {
  const [first, second] = [p, q].map(({ terminals }) => [terminals.a, terminals.b].sort().join(' '))
  return first === second
}

/**
 * Chooses places for the parts of `after` that `before` does not have. Everything else stays where it is.
 * A part that replaces another takes its place. The rest go near what they connect to.
 */
export const placeNewParts = (before: CircuitDocument, after: Circuit): Places => {
  const kept = new Set(before.circuit.components.map(({ id }) => id))
  const added = after.components.filter(({ id }) => !kept.has(id))
  const removed = before.circuit.components.filter(({ id }) => !after.components.some((part) => part.id === id))

  const placeNext = (places: Places, waiting: readonly Component[], freed: readonly Component[]): Places => {
    // Parts with more ends to go by come first, because the others can then go by them.
    const guidance = (part: Component) => ENDS.filter((end) => endsOn(after, places, part.terminals[end]).length > 0).length
    const [next, ...rest] = waiting.toSorted((p, q) => guidance(q) - guidance(p))
    if (!next) return places
    const replaced = freed.find((old) => joinSameNets(old, next))
    const old = replaced && before.placement.parts[replaced.id]
    // The end that was at one side of the old part must stay there, so the new part may have to be turned round.
    const isTurned = replaced !== undefined && replaced.terminals.a !== next.terminals.a
    const spot = old
      ? { ...old, rotation: isTurned ? (((old.rotation + 180) % 360) as Rotation) : old.rotation }
      : bestSpot(before, after, places, next)
    const { [replaced?.id ?? '']: _, ...others } = places
    return placeNext({ ...others, [next.id]: spot }, rest, freed.filter((part) => part !== replaced))
  }
  const all = placeNext(before.placement.parts, added, removed)
  return Object.fromEntries(added.flatMap(({ id }) => (all[id] ? [[id, all[id]]] : [])))
}

/** Draws a changed circuit: old parts where they were, new parts at the given places. */
export const redraw = (before: CircuitDocument, circuit: Circuit, added: Places): CircuitDocument => {
  const places = { ...before.placement.parts, ...added }
  return finish({
    circuit,
    placement: { ...before.placement, parts: Object.fromEntries(circuit.components.flatMap(({ id }) => (places[id] ? [[id, places[id]]] : []))) },
  })
}
