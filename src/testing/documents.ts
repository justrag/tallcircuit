import type { ComponentId } from '#/domain/circuit'
import type { CircuitDocument, PlacedPart } from '#/domain/document'
import { documentFrom } from '#/domain/edit'
import { examples } from '#/domain/examples'

const placements = {
  bypass: {
    V1: { x: 0, y: 120, rotation: 0 }, L1: { x: 144, y: 0, rotation: 0 },
    L2: { x: 144, y: 120, rotation: 0 }, S1: { x: 288, y: 120, rotation: 0 },
  },
  'series-parallel': {
    V1: { x: 0, y: 120, rotation: 0 }, R1: { x: 144, y: 0, rotation: 0 },
    R2: { x: 144, y: 120, rotation: 0 }, R3: { x: 288, y: 120, rotation: 0 },
  },
  bridge: {
    V1: { x: 0, y: 96, rotation: 0 }, R1: { x: 144, y: 0, rotation: 0 }, R2: { x: 384, y: 0, rotation: 0 },
    R3: { x: 144, y: 192, rotation: 0 }, R4: { x: 384, y: 192, rotation: 0 }, R5: { x: 264, y: 96, rotation: 270 },
  },
} satisfies Readonly<Record<string, Readonly<Record<ComponentId, PlacedPart>>>>

/** Example circuits with fixed positions, so stories do not depend on automatic layout. */
export const exampleDocument = (id: keyof typeof placements): CircuitDocument => {
  const example = examples.find((candidate) => candidate.id === id)
  if (!example) throw new Error(`No placed example called ${id}`)
  return documentFrom(example.circuit, placements[id])
}
