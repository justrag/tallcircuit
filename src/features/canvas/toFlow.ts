import { Position, type Edge, type Node } from '@xyflow/react'
import type { Component, ComponentId, Terminal, TerminalName } from '#/domain/circuit'
import { defaultSide, outwards, placedTerminals, terminalPoint, type CircuitDocument, type LabelSide, type PlacedPart, type Rotation } from '#/domain/document'
import { describeValue } from '#/domain/format'
import type { Point } from '#/domain/geometry'
import { labelSides } from '#/domain/labels'
import { looseEnds, type Highlights, type Mark } from '#/domain/review'
import type { PartResult } from '#/domain/solve'

export type PartNode = Node<{ component: Component; rotation: Rotation; result: PartResult | undefined; loose: readonly TerminalName[]; labelSide: LabelSide; mark: Mark | undefined }, 'part'>
export type WireEdge = Edge<{ from: Terminal; points: readonly Point[] }, 'wire'>

const HANDLE = 16

/**
 * Every node is a square of this size, however its part is turned. React Flow positions a dragged node by its
 * size, so a node that changed shape during a drag would drift away from the pointer.
 */
const NODE = 72

const sideOf = ({ x, y }: Point): Position =>
  y < 0 ? Position.Top : y > 0 ? Position.Bottom : x > 0 ? Position.Right : Position.Left

export const handleSide = (rotation: Rotation, terminal: 'a' | 'b'): Position =>
  sideOf(outwards({ x: 0, y: 0, rotation }, terminal))

export const wireId = ({ componentId, terminal }: Terminal): string => `${componentId}/${terminal}`

const toNode = (component: Component, part: PlacedPart, data: Pick<PartNode['data'], 'result' | 'loose' | 'labelSide' | 'mark'>): PartNode => ({
  id: component.id,
  type: 'part',
  position: { x: part.x, y: part.y },
  // Set here rather than for the whole canvas, which React Flow applies only after the first frame.
  origin: [0.5, 0.5],
  width: NODE,
  height: NODE,
  measured: { width: NODE, height: NODE },
  // Giving terminal positions here means wires are right on the first render, before anything is measured.
  handles: (['a', 'b'] as const).map((terminal) => {
    const point = terminalPoint({ x: NODE / 2, y: NODE / 2, rotation: part.rotation }, terminal)
    return {
      id: terminal, type: 'source', position: handleSide(part.rotation, terminal),
      x: point.x - HANDLE / 2, y: point.y - HANDLE / 2, width: HANDLE, height: HANDLE,
    }
  }),
  ariaLabel: [component.name, component.kind, describeValue(component), ...(data.mark ? [data.mark.text] : [])].join(', '),
  data: { component, rotation: part.rotation, ...data },
})

export const toNodes = (
  document: CircuitDocument,
  selected: readonly ComponentId[],
  results: ReadonlyMap<ComponentId, PartResult> | undefined,
  highlights?: Highlights,
): PartNode[] => {
  const { circuit, placement } = document
  const sides = labelSides(document)
  return [
  // Removed parts are only pictures. Their IDs may be in use again.
  ...(highlights?.removed ?? []).map(({ component, place }): PartNode => ({
    ...toNode({ ...component, id: `removed-${component.id}` }, place, { result: undefined, loose: [], labelSide: defaultSide(place), mark: { kind: 'removed', text: 'removed' } }),
    selectable: false,
  })),
  ...circuit.components.flatMap((component): PartNode[] => {
    const part = placement.parts[component.id]
    if (!part) return []
    const node = toNode(component, part, { result: results?.get(component.id), loose: looseEnds(circuit, component), labelSide: sides[component.id] ?? defaultSide(part), mark: highlights?.marks.get(component.id) })
    return [{ ...node, selected: selected.includes(component.id) }]
  }),
  ]
}

export const toEdges = (document: CircuitDocument, selected: readonly Terminal[], rewired: readonly Terminal[] = []): WireEdge[] => {
  const chosen = new Set(selected.map(wireId))
  const changed = new Set(rewired.map(wireId))
  return document.circuit.nets.flatMap(({ id }) => {
    const terminals = placedTerminals(document, id)
    return (document.placement.wires[id] ?? []).flatMap(({ from, points }): WireEdge[] => {
      // React Flow needs both ends of an edge. The path itself comes from our router.
      const other = terminals.find(({ componentId, terminal }) => componentId !== from.componentId || terminal !== from.terminal)
      // A net with two ends has one wire, which belongs to both.
      const ends = terminals.length === 2 ? terminals : [from]
      return other
        ? [{
            ...(ends.some((end) => changed.has(wireId(end))) ? { className: 'wire-changed' } : {}),
            id: wireId(from), type: 'wire', data: { from, points }, selected: chosen.has(wireId(from)),
            source: from.componentId, sourceHandle: from.terminal, target: other.componentId, targetHandle: other.terminal,
          }]
        : []
    })
  })
}
