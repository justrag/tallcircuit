import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api'
import {
  terminalsOnNet,
  type Circuit,
  type Component,
  type ComponentId,
  type NetId,
  type Terminal,
  type TerminalName,
} from '#/domain/circuit'
import { GRID, snap, type Branch, type CircuitDocument, type PlacedPart } from '#/domain/document'
import { simplify, type Point } from '#/domain/geometry'
import { updateWires } from '#/domain/routing'

/** Space reserved for a part and its label. Terminals sit at the top and bottom of the symbol. */
const PART = { width: 136, height: 72, terminalX: 24 } as const
const NET_SIZE = 2

export type RunElk = (graph: ElkNode) => Promise<ElkNode>

const partNode = (id: ComponentId) => `part:${id}`
const netNode = (id: NetId) => `net:${id}`

/** Number of parts between a starting net and every net that can be reached from it. */
const distancesFrom = (
  start: NetId,
  components: readonly Component[],
): ReadonlyMap<NetId, number> => {
  const visit = (
    frontier: readonly NetId[],
    known: ReadonlyMap<NetId, number>,
    distance: number,
  ): ReadonlyMap<NetId, number> => {
    const next = [
      ...new Set(
        components.flatMap(({ terminals: { a, b } }) => [
          ...(frontier.includes(a) && !known.has(b) ? [b] : []),
          ...(frontier.includes(b) && !known.has(a) ? [a] : []),
        ]),
      ),
    ]
    return next.length === 0
      ? known
      : visit(next, new Map([...known, ...next.map((id) => [id, distance] as const)]), distance + 1)
  }
  return visit([start], new Map([[start, 0]]), 1)
}

/**
 * Decides which way up each part goes: the terminal closer to the first battery's
 * positive side is drawn at the top, so current generally flows down the page.
 */
export const chooseTops = (circuit: Circuit): ReadonlyMap<ComponentId, TerminalName> => {
  const source = circuit.components.find(({ kind }) => kind === 'battery')
  if (!source) return new Map(circuit.components.map(({ id }) => [id, 'a']))
  const others = circuit.components.filter(
    ({ id, kind }) => id !== source.id && kind !== 'battery',
  )
  const fromTop = distancesFrom(source.terminals.a, others)
  const fromBottom = distancesFrom(source.terminals.b, others)
  const depth = (net: NetId) => (fromTop.get(net) ?? 0) - (fromBottom.get(net) ?? 0)
  return new Map(
    circuit.components.map(({ id, kind, terminals }) => [
      id,
      kind !== 'battery' && depth(terminals.b) < depth(terminals.a) ? 'b' : 'a',
    ]),
  )
}

type Connection = {
  readonly netId: NetId
  readonly from: string
  readonly to: string
}

/** A net joining one part's bottom to another's top is a plain wire. Others need a meeting point. */
const connectionsOf = (
  circuit: Circuit,
  tops: ReadonlyMap<ComponentId, TerminalName>,
): readonly Connection[] =>
  circuit.nets.flatMap(({ id: netId }) => {
    const terminals = terminalsOnNet(circuit, netId)
    const isTop = ({ componentId, terminal }: (typeof terminals)[number]) =>
      tops.get(componentId) === terminal
    const below = terminals.filter(isTop).map(({ componentId }) => partNode(componentId))
    const above = terminals
      .filter((terminal) => !isTop(terminal))
      .map(({ componentId }) => partNode(componentId))
    const [from, to] = [above[0], below[0]]
    if (above.length === 1 && below.length === 1 && from && to) return [{ netId, from, to }]
    return [
      ...above.map((part) => ({ netId, from: part, to: netNode(netId) })),
      ...below.map((part) => ({ netId, from: netNode(netId), to: part })),
    ]
  })

const elkChild = (id: string, width: number, height: number, terminalX: number): ElkNode => ({
  id,
  width,
  height,
  layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
  ports: [
    { id: `${id}:top`, x: terminalX, y: 0, width: 0, height: 0, layoutOptions: { 'elk.port.side': 'NORTH' } },
    { id: `${id}:bottom`, x: terminalX, y: height, width: 0, height: 0, layoutOptions: { 'elk.port.side': 'SOUTH' } },
  ],
})

export const toElkGraph = (circuit: Circuit): ElkNode => {
  const connections = connectionsOf(circuit, chooseTops(circuit))
  const netNodes = [
    ...new Set(connections.flatMap(({ from, to }) => [from, to]).filter((id) => id.startsWith('net:'))),
  ]
  return {
    id: 'circuit',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      // Keep parts in the order they were described, with the battery first, on the left.
      'elk.layered.crossingMinimization.forceNodeModelOrder': 'true',
      // This combination gave the fewest bends across the example circuits.
      'elk.layered.layering.strategy': 'LONGEST_PATH',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.nodePlacement.favorStraightEdges': 'true',
      'elk.spacing.nodeNode': String(2 * GRID),
      'elk.layered.spacing.nodeNodeBetweenLayers': String(3 * GRID),
      'elk.layered.spacing.edgeNodeBetweenLayers': String(2 * GRID),
      'elk.spacing.edgeNode': String(2 * GRID),
      'elk.spacing.edgeEdge': String(2 * GRID),
      'elk.layered.spacing.edgeEdgeBetweenLayers': String(2 * GRID),
    },
    children: [
      ...circuit.components.map(({ id }) =>
        elkChild(partNode(id), PART.width, PART.height, PART.terminalX),
      ),
      ...netNodes.map((id) => elkChild(id, NET_SIZE, NET_SIZE, NET_SIZE / 2)),
    ],
    edges: connections.map(({ from, to }, index) => ({
      id: String(index),
      sources: [`${from}:bottom`],
      targets: [`${to}:top`],
    })),
  }
}

const routeOf = (edge: ElkExtendedEdge | undefined): readonly Point[] =>
  (edge?.sections ?? []).flatMap(({ startPoint, bendPoints = [], endPoint }) => [
    startPoint,
    ...bendPoints,
    endPoint,
  ])

/**
 * Where a net's wires meet. If they all leave on the same side, the meeting point
 * moves onto their shared horizontal wire, which removes a dangling stub.
 */
const meetingPoint = (
  node: ElkNode,
  above: readonly (readonly Point[])[],
  below: readonly (readonly Point[])[],
): Point => {
  const x = (node.x ?? 0) + NET_SIZE / 2
  const y = (node.y ?? 0) + NET_SIZE / 2
  const bends = (routes: readonly (readonly Point[])[], index: number) =>
    routes.filter((route) => route.length > 2).flatMap((route) => route.at(index)?.y ?? [])
  const upperRail = above.length === 0 ? bends(below, 1) : []
  const lowerRail = below.length === 0 ? bends(above, -2) : []
  if (upperRail.length > 0) return { x, y: Math.min(...upperRail) }
  if (lowerRail.length > 0) return { x, y: Math.max(...lowerRail) }
  return { x, y }
}

/** Moves a point onto the grid. Points that were in line stay in line. */
const onGrid = ({ x, y }: Point): Point => ({ x: snap(x), y: snap(y) })

/** Turns elkjs output into our own document, with everything on the grid. */
export const fromElkGraph = (circuit: Circuit, graph: ElkNode): CircuitDocument => {
  const tops = chooseTops(circuit)
  const nodes = new Map((graph.children ?? []).map((node) => [node.id, node]))
  const edges = new Map((graph.edges ?? []).map((edge) => [edge.id, edge]))
  const routed = connectionsOf(circuit, tops).map((connection, index) => ({
    ...connection,
    route: routeOf(edges.get(String(index))),
  }))

  const branchesOf = (netId: NetId): readonly Branch[] => {
    const terminalAt = (node: string, side: 'top' | 'bottom'): Terminal | undefined =>
      terminalsOnNet(circuit, netId).find(
        ({ componentId, terminal }) =>
          partNode(componentId) === node && (tops.get(componentId) === terminal) === (side === 'top'),
      )
    const connections = routed.filter((connection) => connection.netId === netId)
    const node = nodes.get(netNode(netId))
    if (!node) {
      return connections.flatMap(({ from, route }) => {
        const start = terminalAt(from, 'bottom')
        return start ? [{ from: start, points: simplify(route.map(onGrid)) }] : []
      })
    }
    const above = connections.filter(({ to }) => to === node.id)
    const below = connections.filter(({ from }) => from === node.id)
    const meeting = meetingPoint(node, above.map(({ route }) => route), below.map(({ route }) => route))
    const branches = [
      ...above.map(({ from, route }) => ({ from: terminalAt(from, 'bottom'), route })),
      ...below.map(({ to, route }) => ({ from: terminalAt(to, 'top'), route: route.toReversed() })),
    ].flatMap(({ from, route }): readonly Branch[] =>
      from ? [{ from, points: simplify([...route.slice(0, -1), meeting].map(onGrid)) }] : [],
    )
    const [first, second, ...others] = branches
    return first && second && others.length === 0
      ? [{ from: first.from, points: simplify([...first.points, ...second.points.toReversed()]) }]
      : branches
  }

  return {
    circuit,
    placement: {
      parts: Object.fromEntries(
        circuit.components.map(({ id }): readonly [ComponentId, PlacedPart] => {
          const node = nodes.get(partNode(id))
          const centre = { x: (node?.x ?? 0) + PART.terminalX, y: (node?.y ?? 0) + PART.height / 2 }
          return [id, { ...onGrid(centre), rotation: tops.get(id) === 'b' ? 180 : 0 }]
        }),
      ),
      wires: Object.fromEntries(
        circuit.nets.flatMap(({ id }) => {
          const branches = terminalsOnNet(circuit, id).length > 1 ? branchesOf(id) : []
          return branches.length > 0 ? [[id, branches] as const] : []
        }),
      ),
    },
  }
}

export const layoutCircuit = async (runElk: RunElk, circuit: Circuit): Promise<CircuitDocument> =>
  updateWires(fromElkGraph(circuit, await runElk(toElkGraph(circuit))))
