import { labelSides } from './labels'
import type { NetId } from './circuit'
import { GRID, labelBox, placedTerminals, symbolBox, type Branch, type CircuitDocument, type PlacedTerminal } from './document'
import { boxesOverlap, crossesBox, meetingOf, samePoint, segmentsOf, simplify, type Box, type Point, type Segment } from './geometry'

/** What makes a route unattractive. Lower totals win. */
const COST = { throughPart: 5000, alongOtherWire: 2000, touchOtherWire: 800, throughLabel: 120, crossOtherWire: 60, bend: 24 } as const

type Surroundings = {
  /** Small areas around the ends of parts on other nets. A wire there would look connected. */
  readonly otherEnds: readonly Box[]
  readonly symbols: readonly Box[]
  readonly labels: readonly Box[]
  readonly otherWires: readonly Segment[]
}

const distance = (p: Point, q: Point) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y)

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)

/** What a straight piece costs because of the things around it, on top of its length. */
const obstacleCost = (segment: Segment, { otherEnds, symbols, labels, otherWires }: Surroundings): number => {
  const wires = otherWires.map((other): number => {
    switch (meetingOf(segment, other)) {
      case 'overlap': return COST.alongOtherWire
      case 'touch': return COST.touchOtherWire
      case 'cross': return COST.crossOtherWire
      case 'none': return 0
    }
  })
  return (
    COST.throughPart * otherEnds.filter((box) => crossesBox(segment, box)).length +
    COST.throughPart * symbols.filter((box) => crossesBox(segment, box)).length +
    COST.throughLabel * labels.filter((box) => crossesBox(segment, box)).length +
    sum(wires)
  )
}

type Priced = { readonly route: readonly Point[]; readonly cost: number }

/**
 * The route with its cost, or undefined if that is not below `limit`. Obstacles only add to the cost,
 * so most routes can be given up after looking at their length, which makes routing much faster.
 */
const priceBelow = (limit: number, route: readonly Point[], extra: number, surroundings: Surroundings): Priced | undefined => {
  const segments = segmentsOf(route)
  const least = extra + sum(segments.map(([p, q]) => distance(p, q) + COST.bend))
  const cost = segments.reduce((total, segment) => (total < limit ? total + obstacleCost(segment, surroundings) : total), least)
  return cost < limit ? { route, cost } : undefined
}

const stepOut = ({ point, out }: PlacedTerminal): Point => ({ x: point.x + out.x * GRID, y: point.y + out.y * GRID })

/** Only things near the wire can affect it, which keeps routing fast in large circuits. */
const nearby = (p: Point, q: Point, all: Surroundings): Surroundings => {
  const margin = 12 * GRID
  const region = {
    x: Math.min(p.x, q.x) - margin,
    y: Math.min(p.y, q.y) - margin,
    width: Math.abs(p.x - q.x) + 2 * margin,
    height: Math.abs(p.y - q.y) + 2 * margin,
  }
  const inRegion = (box: Box) => boxesOverlap(box, region)
  return {
    otherEnds: all.otherEnds.filter(inRegion),
    symbols: all.symbols.filter(inRegion),
    labels: all.labels.filter(inRegion),
    otherWires: all.otherWires.filter((segment) => crossesBox(segment, region)),
  }
}

/**
 * Tries every route with up to three straight pieces between two points, where the
 * middle piece is halfway or just beside a part, and picks the cheapest that costs less than `limit`.
 */
const bestRoute = (
  start: PlacedTerminal,
  goal: Point,
  ending: readonly Point[],
  all: Surroundings,
  limit = Infinity,
): Priced | undefined => {
  const s = stepOut(start)
  const lead = distance(start.point, s)
  if (lead + distance(s, goal) + COST.bend >= limit) return undefined
  const surroundings = nearby(s, goal, all)
  const boxes = [...surroundings.symbols, ...surroundings.labels]
  const columns = new Set([
    s.x, goal.x, Math.round((s.x + goal.x) / 2 / GRID) * GRID,
    ...boxes.flatMap(({ x, width }) => [x - GRID, x + width + GRID]),
  ])
  const rows = new Set([
    s.y, goal.y, Math.round((s.y + goal.y) / 2 / GRID) * GRID,
    ...boxes.flatMap(({ y, height }) => [y - GRID, y + height + GRID]),
  ])
  const middles: readonly Segment[] = [
    ...[...columns].map((x): Segment => [{ x, y: s.y }, { x, y: goal.y }]),
    ...[...rows].map((y): Segment => [{ x: s.x, y }, { x: goal.x, y }]),
  ]
  return middles.reduce<Priced | undefined>((best, middle) => {
    const [p, q] = middle
    const below = best?.cost ?? limit
    // A route costs at least its length, or the extra for doubling back. Most routes lose here, at almost no cost.
    if (Math.min(lead + distance(s, p) + distance(p, q) + distance(q, goal) + COST.bend, COST.alongOtherWire) >= below) return best
    // Checked before simplifying, so doubling back over itself still costs extra.
    const route = [start.point, s, ...middle, goal, ...ending]
    return priceBelow(below, simplify(route), doublesBack(route) ? COST.alongOtherWire : 0, surroundings) ?? best
  }, undefined)
}

type Joined = Priced & { readonly index: number }

/**
 * The cheapest route from a terminal to any of these points, or the first of them if several cost the same.
 * Near points are tried first: they usually win, and then most others are too far away to need a closer look.
 */
const bestRouteToAny = (start: PlacedTerminal, goals: readonly Point[], surroundings: Surroundings): Priced | undefined => {
  const from = stepOut(start)
  return goals
    .map((goal, index) => ({ goal, index, away: distance(from, goal) }))
    .toSorted((p, q) => p.away - q.away)
    .reduce<Joined | undefined>((best, { goal, index }) => {
      // Costs are whole numbers, so adding one lets an earlier point win with the same cost.
      const limit = best && best.cost + (index < best.index ? 1 : 0)
      const found = bestRoute(start, goal, [], surroundings, limit)
      return found ? { ...found, index } : best
    }, undefined)
}

/** True if a route turns straight back along the way it came. */
const doublesBack = (route: readonly Point[]): boolean => {
  const steps = segmentsOf(route)
    .map(([p, q]) => ({ x: Math.sign(q.x - p.x), y: Math.sign(q.y - p.y) }))
    .filter(({ x, y }) => x !== 0 || y !== 0)
  return steps.some((step, index) => {
    const next = steps[index + 1]
    return next !== undefined && step.x === -next.x && step.y === -next.y
  })
}

const clamp = (value: number, p: number, q: number) => Math.min(Math.max(value, Math.min(p, q)), Math.max(p, q))

/** Places on existing wires where a new wire could join: corners, straight across, and just past anything beside the start. */
const joiningPoints = (wires: readonly (readonly Point[])[], from: Point, { symbols, labels }: Surroundings): readonly Point[] => {
  const reach = 4 * GRID
  const region = { x: from.x - reach, y: from.y - reach, width: 2 * reach, height: 2 * reach }
  const detours = [...symbols, ...labels]
    .filter((box) => boxesOverlap(box, region))
    .flatMap(({ x, y, width, height }) => [{ x: x - GRID, y: y - GRID }, { x: x + width + GRID, y: y + height + GRID }])
  const points = wires.flatMap((wire) => [
    ...wire.slice(1, -1),
    ...segmentsOf(wire).flatMap(([p, q]) =>
      [from, ...detours].map(({ x, y }) => ({ x: clamp(x, p.x, q.x), y: clamp(y, p.y, q.y) })),
    ),
  ])
  return [...new Map(points.map((point) => [`${point.x},${point.y}`, point])).values()]
}

/** Cuts a wire in two at a point on it. Both halves end at that point. */
const splitAt = (wire: readonly Point[], point: Point): readonly [readonly Point[], readonly Point[]] => {
  const index = segmentsOf(wire).findIndex(
    ([p, q]) => clamp(point.x, p.x, q.x) === point.x && clamp(point.y, p.y, q.y) === point.y,
  )
  return [
    simplify([...wire.slice(0, index + 1), point]),
    simplify([...wire.slice(index + 1).toReversed(), point]),
  ]
}

const nearestTo = (points: readonly Point[], terminals: readonly PlacedTerminal[]): PlacedTerminal | undefined =>
  terminals
    .map((terminal) => ({ terminal, away: Math.min(...points.map((point) => distance(point, terminal.point))) }))
    .reduce<{ terminal: PlacedTerminal; away: number } | undefined>((best, next) => (best && best.away <= next.away ? best : next), undefined)
    ?.terminal

const without = (terminals: readonly PlacedTerminal[], removed: PlacedTerminal) =>
  terminals.filter((terminal) => terminal !== removed)

const asBranch = ({ componentId, terminal }: PlacedTerminal, points: readonly Point[]): Branch => ({
  from: { componentId, terminal },
  points,
})

/** Joins the remaining terminals to the wires drawn so far, nearest first. */
const joinRemaining = (
  drawn: readonly Branch[],
  remaining: readonly PlacedTerminal[],
  surroundings: Surroundings,
): readonly Branch[] => {
  const wires = drawn.map(({ points }) => points)
  const next = nearestTo(wires.flat(), remaining)
  if (!next) return drawn
  const best = bestRouteToAny(next, joiningPoints(wires, stepOut(next), surroundings), surroundings)
  const branch = asBranch(next, best?.route ?? [next.point])
  return joinRemaining([...drawn, branch], without(remaining, next), surroundings)
}

/** Draws the wires of one net. */
export const routeNet = (terminals: readonly PlacedTerminal[], surroundings: Surroundings): readonly Branch[] => {
  const [first, ...others] = terminals
  const second = first && nearestTo([first.point], others)
  if (!first || !second) return []
  const base = bestRoute(first, stepOut(second), [second.point], surroundings)?.route ?? [first.point, second.point]
  const remaining = without(others, second)
  const third = nearestTo(base, remaining)
  if (!third) return [asBranch(first, base)]

  // The third terminal decides where the first wire is cut, so that each terminal has its own branch.
  const best = bestRouteToAny(third, joiningPoints([base], stepOut(third), surroundings), surroundings)
  const route = best?.route ?? [third.point]
  const [fromFirst, fromSecond] = splitAt(base, route.at(-1) ?? third.point)
  return joinRemaining(
    [asBranch(first, fromFirst), asBranch(second, fromSecond), asBranch(third, route)],
    without(remaining, third),
    surroundings,
  )
}

const sameTerminal = (p: Branch['from'], q: Branch['from']) => p.componentId === q.componentId && p.terminal === q.terminal

/** True if stored wires still reach every terminal where it is now, clear of parts and the ends of other nets. */
const isUpToDate = (branches: readonly Branch[], terminals: readonly PlacedTerminal[], obstacles: readonly Box[]): boolean => {
  const startsRight = branches.every(({ from, points }) =>
    terminals.some((terminal) => sameTerminal(terminal, from) && points[0] && samePoint(terminal.point, points[0])),
  )
  const ends = branches.flatMap(({ points }) => [points[0], points.at(-1)])
  const reachesAll = terminals.every(({ point }) => ends.some((end) => end && samePoint(end, point)))
  const expected = terminals.length === 2 ? 1 : terminals.length
  return (
    startsRight && reachesAll && branches.length === expected &&
    branches.every(({ points }) => segmentsOf(points).every((segment) => !obstacles.some((box) => crossesBox(segment, box))))
  )
}

/** Keeps wires that are still right and redraws the rest. */
export const updateWires = (document: CircuitDocument): CircuitDocument => {
  const parts = Object.values(document.placement.parts)
  const symbols = parts.map(symbolBox)
  // Labels move out of each other's way first. Wires then go round them.
  const sides = labelSides({ ...document, placement: { ...document.placement, wires: {} } })
  const labels = Object.entries(document.placement.parts).map(([id, part]) => labelBox(part, sides[id]))
  const ends = document.circuit.nets.flatMap(({ id }) =>
    placedTerminals(document, id).map(({ point }) => ({ netId: id, box: { x: point.x - 1, y: point.y - 1, width: 2, height: 2 } })),
  )
  const otherEndsFor = (netId: NetId) => ends.filter((end) => end.netId !== netId).map(({ box }) => box)
  const nets = document.circuit.nets
    .map(({ id }) => ({ id, terminals: placedTerminals(document, id) }))
    .filter(({ terminals }) => terminals.length > 1)
  const isKept = ({ id, terminals }: (typeof nets)[number]) =>
    isUpToDate(document.placement.wires[id] ?? [], terminals, [...symbols, ...otherEndsFor(id)])

  const kept = nets.filter(isKept).map(({ id }) => [id, document.placement.wires[id] ?? []] as const)
  const wires = nets
    .filter((net) => !isKept(net))
    .reduce<readonly (readonly [NetId, readonly Branch[]])[]>((drawn, { id, terminals }) => {
      const otherWires = drawn.flatMap(([, branches]) => branches.flatMap(({ points }) => segmentsOf(points)))
      return [...drawn, [id, routeNet(terminals, { otherEnds: otherEndsFor(id), symbols, labels, otherWires })]]
    }, kept)
  return { ...document, placement: { ...document.placement, wires: Object.fromEntries(wires) } }
}
