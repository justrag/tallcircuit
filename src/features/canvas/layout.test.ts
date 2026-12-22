import ELK from 'elkjs/lib/elk.bundled.js'
import { describe, expect, test } from 'vitest'
import { examples } from '#/domain/examples'
import { updateWires } from '#/domain/routing'
import { countSharedWires, countWiresThroughParts, expectConnected, expectPartsApart } from '#/testing/drawing'
import { layoutCircuit } from './layout'

const elk = new ELK()
const place = (circuit: Parameters<typeof layoutCircuit>[1]) => layoutCircuit((graph) => elk.layout(graph), circuit)

describe.each(examples)('layout of "$title"', ({ circuit }) => {
  test('is readable', async () => {
    const document = await place(circuit)
    expectPartsApart(document)
    expectConnected(document)
    expect(countWiresThroughParts(document)).toBe(0)
    expect(countSharedWires(document)).toBe(0)
  })
  test('has the battery on the left', async () => {
    const { parts } = (await place(circuit)).placement
    expect(parts['V1']?.x).toBe(Math.min(...Object.values(parts).map(({ x }) => x)))
  })
  test('can also be wired by our own router', async () => {
    const { placement } = await place(circuit)
    const document = updateWires({ circuit, placement: { parts: placement.parts, wires: {} } })
    expectConnected(document)
    expect(countWiresThroughParts(document)).toBe(0)
    expect(countSharedWires(document)).toBe(0)
  })
})
