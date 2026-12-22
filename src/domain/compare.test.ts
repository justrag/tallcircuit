import * as fc from 'fast-check'
import { expect, test } from 'vitest'
import { circuitFrom, type Circuit, type Component } from './circuit'
import { sameCircuit } from './compare'
import { examples } from './examples'
import { anyCircuit, battery, resistor } from '#/testing/circuits'

/** The same circuit with other IDs and names, in another order, and with parts that have no direction turned round. */
const disguise = (circuit: Circuit): Circuit =>
  circuitFrom(
    circuit.components.toReversed().map((part, index): Component => {
      const [a, b] = [`other-${part.terminals.a}`, `other-${part.terminals.b}`]
      return { ...part, id: `x${index}`, name: `X${index}`, terminals: part.kind === 'battery' ? { a, b } : { a: b, b: a } }
    }),
  )

test('recognises the same circuit in disguise', async () => {
  await fc.assert(fc.property(anyCircuit, (circuit) => { expect(sameCircuit(circuit, disguise(circuit))).toBe(true) }), { numRuns: 200 })
})

test('tells all the examples apart', () => {
  examples.forEach((p) => examples.forEach((q) => { expect(sameCircuit(p.circuit, q.circuit)).toBe(p.id === q.id) }))
})

test('notices a changed value, a turned battery and a moved connection', () => {
  const original = circuitFrom([battery('V1', 9, 'p', 'n'), battery('V2', 5, 'p', 'x'), resistor('R1', 10, 'x', 'n')])
  const changed = [
    circuitFrom([battery('V1', 9, 'p', 'n'), battery('V2', 5, 'p', 'x'), resistor('R1', 11, 'x', 'n')]),
    circuitFrom([battery('V1', 9, 'p', 'n'), battery('V2', 5, 'x', 'p'), resistor('R1', 10, 'x', 'n')]),
    circuitFrom([battery('V1', 9, 'p', 'n'), battery('V2', 5, 'p', 'n'), resistor('R1', 10, 'p', 'n')]),
  ]
  changed.forEach((circuit) => { expect(sameCircuit(original, circuit)).toBe(false) })
})
