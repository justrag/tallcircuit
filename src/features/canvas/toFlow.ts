import type { Edge, Node } from '@xyflow/react'
import type { Component } from '#/domain/circuit'
import type { Point } from './geometry'
import { PART, type CircuitLayout } from './layout'

export type PartNode = Node<{ component: Component; flipped: boolean }, 'part'>
export type NetNode = Node<Record<string, never>, 'net'>
export type JunctionNode = Node<Record<string, never>, 'junction'>
export type CircuitNode = PartNode | NetNode | JunctionNode
export type WireEdge = Edge<{ points: readonly Point[] }, 'wire'>

const fixed = { draggable: false, selectable: false, focusable: false } as const

/** Translates our layout into React Flow's nodes and edges. */
export const toFlow = (
  layout: CircuitLayout,
): { readonly nodes: CircuitNode[]; readonly edges: WireEdge[] } => ({
  nodes: [
    ...layout.parts.map(({ component, top, x, y }): PartNode => ({
      id: `part:${component.id}`,
      type: 'part',
      position: { x, y },
      width: PART.width,
      height: PART.height,
      data: { component, flipped: top === 'b' },
    })),
    ...layout.nets.map(({ id, x, y }): NetNode => ({
      id: `net:${id}`, type: 'net', position: { x, y }, width: 1, height: 1, data: {}, ...fixed,
    })),
    ...layout.junctions.map(({ x, y }): JunctionNode => ({
      id: `junction:${x},${y}`, type: 'junction', position: { x: x - 4, y: y - 4 }, width: 8, height: 8, data: {}, ...fixed,
    })),
  ],
  edges: layout.wires.map(({ id, from, to, points }): WireEdge => ({
    id, source: from, target: to, type: 'wire', data: { points },
  })),
})
