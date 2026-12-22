import { expect } from 'vitest'
import { placedTerminals, symbolBox, type CircuitDocument } from '#/domain/document'
import { boxesOverlap, crossesBox, meetingOf, samePoint, segmentsOf } from '#/domain/geometry'

const wiresIn = ({ placement }: CircuitDocument) =>
  Object.entries(placement.wires).flatMap(([netId, branches]) =>
    branches.flatMap(({ points }) => segmentsOf(points).map((segment) => ({ netId, segment }))),
  )

export const countWiresThroughParts = (document: CircuitDocument): number =>
  wiresIn(document).filter(({ segment }) =>
    Object.values(document.placement.parts).some((part) => crossesBox(segment, symbolBox(part))),
  ).length

export const countSharedWires = (document: CircuitDocument): number => {
  const wires = wiresIn(document)
  return wires.flatMap((wire, index) =>
    wires.slice(index + 1).filter(
      (other) => other.netId !== wire.netId && ['overlap', 'touch'].includes(meetingOf(wire.segment, other.segment)),
    ),
  ).length
}

/** Every net is drawn in one piece that reaches each of its terminals. */
export const expectConnected = (document: CircuitDocument) => {
  wiresIn(document).forEach(({ segment: [p, q] }) => expect(p.x === q.x || p.y === q.y).toBe(true))
  document.circuit.nets.forEach(({ id }) => {
    const terminals = placedTerminals(document, id)
    if (terminals.length < 2) return
    const segments = (document.placement.wires[id] ?? []).flatMap(({ points }) => segmentsOf(points))
    const spread = (reached: typeof segments): typeof segments => {
      const next = segments.filter((segment) => reached.includes(segment) || reached.some((other) => meetingOf(segment, other) !== 'none'))
      return next.length === reached.length ? reached : spread(next)
    }
    expect(spread(segments.slice(0, 1))).toHaveLength(segments.length)
    terminals.forEach(({ point }) =>
      expect(segments.some(([p, q]) => samePoint(p, point) || samePoint(q, point))).toBe(true),
    )
  })
}

export const expectPartsApart = ({ placement }: CircuitDocument) => {
  const boxes = Object.values(placement.parts).map(symbolBox)
  boxes.forEach((box, index) => boxes.slice(index + 1).forEach((other) => expect(boxesOverlap(box, other)).toBe(false)))
}
