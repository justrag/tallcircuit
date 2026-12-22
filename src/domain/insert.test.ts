import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { emptyDocument, placedTerminals, type CircuitDocument } from './document'
import { addPart, connect, setValue } from './edit'
import { crossesBox, segmentsOf } from './geometry'
import { dropParts } from './insert'
import { solve } from './solve'
import { exampleDocument } from '#/testing/documents'
import { expectConnected } from '#/testing/drawing'

const drop = (document: CircuitDocument, id: string, x: number, y: number) => dropParts(document, new Map([[id, { x, y }]]))
const far = { x: 2000, y: 2000 }
const resultsOf = (document: CircuitDocument) => {
  const result = solve(document.circuit)
  if (!result.ok) throw new Error('The circuit has no solution')
  return result.value
}
const joinedTo = ({ circuit }: CircuitDocument, id: string) => circuit.components.find((part) => part.id === id)?.terminals

/** A battery and a resistor side by side, joined at the top and at the bottom. */
const loop = (): CircuitDocument => {
  const one = addPart(emptyDocument, 'battery', { x: 0, y: 0 })
  const two = addPart(one.document, 'resistor', { x: 360, y: 0 })
  const top = connect(two.document, { componentId: one.id, terminal: 'a' }, { componentId: two.id, terminal: 'a' })
  return connect(top, { componentId: one.id, terminal: 'b' }, { componentId: two.id, terminal: 'b' })
}
const topWire = (document: CircuitDocument) => {
  const points = Object.values(document.placement.wires).flat().flatMap((branch) => branch.points)
  return Math.min(...points.map(({ y }) => y))
}

describe('dropping an unconnected part on a wire', () => {
  test('puts it in series, turned to follow the wire', () => {
    const { document, id } = addPart(loop(), 'resistor', far)
    const after = drop(document, id, 180, topWire(document) + 12)
    expect(resultsOf(after).totalResistance).toBeCloseTo(200, 9)
    expect(after.placement.parts[id]).toEqual({ x: 180, y: topWire(document), rotation: 270 })
    expectConnected(after)
  })

  test('a closed switch dropped anywhere never changes the other results', async () => {
    const inserted = await fc.sample(
      fc.tuple(fc.constantFrom('bypass', 'series-parallel', 'bridge'), fc.integer({ min: -40, max: 440 }), fc.integer({ min: -120, max: 320 })),
      { numRuns: 400, seed: 3 },
    )
    const counts = inserted.map(([example, x, y]) => {
      const before = exampleDocument(example)
      const added = addPart(before, 'switch', far)
      const after = drop(setValue(added.document, added.id, { kind: 'switch', closed: true }), added.id, x, y)
      expectConnected(after)
      const results = resultsOf(after).parts
      resultsOf(before).parts.forEach(({ amps }, id) => { expect(results.get(id)?.amps).toBeCloseTo(amps, 9) })
      return joinedTo(after, added.id)?.a === joinedTo(added.document, added.id)?.a && joinedTo(after, added.id)?.b === joinedTo(added.document, added.id)?.b ? 0 : 1
    })
    // Makes sure the check above is about inserted parts, not only about parts that missed every wire.
    expect(counts.filter((count) => count === 1).length).toBeGreaterThan(50)
  })
})

test('a part that is already connected is only moved', () => {
  const document = loop()
  const [battery] = document.circuit.components
  if (!battery) throw new Error('No battery')
  expect(drop(document, battery.id, 360, topWire(document)).circuit).toBe(document.circuit)
})

test('a wire moves aside when the end of another part lands on it', () => {
  const { document, id } = addPart(loop(), 'resistor', far)
  const after = drop(document, id, 180, topWire(document) - 36)
  expect(after.circuit).toBe(document.circuit)
  const ends = after.circuit.nets.flatMap((net) => placedTerminals(after, net.id)).filter(({ componentId }) => componentId === id)
  const wires = Object.values(after.placement.wires).flat().flatMap(({ points }) => segmentsOf(points))
  ends.forEach(({ point }) => {
    expect(wires.some((wire) => crossesBox(wire, { x: point.x - 1, y: point.y - 1, width: 2, height: 2 }))).toBe(false)
  })
  expectConnected(after)
})
