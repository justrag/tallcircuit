import { Position, type Edge, type Node } from '@xyflow/react'
import { terminalsOnNet, type Component, type ComponentId, type Terminal, type TerminalName } from '#/domain/circuit'
import { outwards, placedTerminals, terminalPoint, type CircuitDocument, type Rotation } from '#/domain/document'
import { describeValue } from '#/domain/format'
import type { Point } from '#/domain/geometry'
import type { PartResult } from '#/domain/solve'

export type PartNode = Node<{ component: Component; rotation: Rotation; result: PartResult | undefined; loose: readonly TerminalName[] }, 'part'>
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

export const toNodes = (
  { circuit, placement }: CircuitDocument,
  selected: readonly ComponentId[],
  results: ReadonlyMap<ComponentId, PartResult> | undefined,
): PartNode[] =>
  circuit.components.flatMap((component): PartNode[] => {
    const part = placement.parts[component.id]
    if (!part) return []
    return [{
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
      selected: selected.includes(component.id),
      ariaLabel: `${component.name}, ${component.kind}, ${describeValue(component)}`,
      data: {
        component,
        rotation: part.rotation,
        result: results?.get(component.id),
        loose: (['a', 'b'] as const).filter((terminal) => terminalsOnNet(circuit, component.terminals[terminal]).length === 1),
      },
    }]
  })

export const toEdges = (document: CircuitDocument, selected: readonly Terminal[]): WireEdge[] => {
  const chosen = new Set(selected.map(wireId))
  return document.circuit.nets.flatMap(({ id }) => {
    const terminals = placedTerminals(document, id)
    return (document.placement.wires[id] ?? []).flatMap(({ from, points }): WireEdge[] => {
      // React Flow needs both ends of an edge. The path itself comes from our router.
      const other = terminals.find(({ componentId, terminal }) => componentId !== from.componentId || terminal !== from.terminal)
      return other
        ? [{
            id: wireId(from), type: 'wire', data: { from, points }, selected: chosen.has(wireId(from)),
            source: from.componentId, sourceHandle: from.terminal, target: other.componentId, targetHandle: other.terminal,
          }]
        : []
    })
  })
}
