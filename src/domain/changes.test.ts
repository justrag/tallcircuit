import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { anyCircuit, battery, lamp, resistor, toggle } from '#/testing/circuits'
import { align, applyChanges, diff, groupChanges, type Change } from './changes'
import { circuitFrom, terminalsOnNet, type Circuit, type Component } from './circuit'
import { sameCircuit } from './compare'
import { validate } from './validate'

const sameId = (before: Circuit) => ({ id }: Component) => before.components.find((part) => part.id === id)
const changesBetween = (before: Circuit, after: Circuit) => diff(before, align(before, after, sameId(before)).circuit)
const idsOf = (groups: readonly (readonly Change[])[]) => groups.map((group) => group.map(({ id }) => id))

const original = circuitFrom([battery('V1', 9, 'p', 'n'), resistor('R1', 100, 'p', 'm'), resistor('R2', 220, 'm', 'n'), resistor('R3', 330, 'm', 'n')])
const withSwitch = circuitFrom([
  battery('V1', 12, 'p', 'n'), resistor('R1', 100, 'p', 'm'), resistor('R2', 220, 'm', 'n'), resistor('R3', 330, 'm', 'x'), toggle('S1', false, 'x', 'n'),
])

test('nothing changed', () => {
  expect(changesBetween(original, original)).toEqual([])
})

test('the follow-up example: a value, a new part and the wire it interrupts', () => {
  const changes = changesBetween(original, withSwitch)
  expect(changes.map(({ kind, componentId }) => `${kind} ${componentId}`)).toEqual(['update V1', 'rewire R3', 'add part-1'])
  expect(idsOf(groupChanges(original, changes))).toEqual([['update V1'], ['rewire R3', 'add part-1']])
})

test('removing a part from a series circuit needs its neighbour to be joined again', () => {
  const changes = changesBetween(withSwitch, original)
  expect(idsOf(groupChanges(withSwitch, changes))).toEqual([['update V1'], ['rewire R3', 'remove S1']])
})

test('replacing a part in series is one decision, but in parallel it is two', () => {
  const series = circuitFrom([battery('V1', 9, 'p', 'n'), resistor('R1', 100, 'p', 'm'), resistor('R2', 100, 'm', 'n')])
  const seriesAfter = circuitFrom([battery('V1', 9, 'p', 'n'), resistor('R1', 100, 'p', 'm'), lamp('L1', 6, 3, 'm', 'n')])
  expect(groupChanges(series, changesBetween(series, seriesAfter))).toHaveLength(1)
  const parallelAfter = circuitFrom([battery('V1', 9, 'p', 'n'), resistor('R1', 100, 'p', 'm'), resistor('R2', 220, 'm', 'n'), lamp('L1', 6, 3, 'm', 'n')])
  expect(groupChanges(original, changesBetween(original, parallelAfter))).toHaveLength(2)
})

test('a new part that takes the name of a removed one goes together with it', () => {
  const after = circuitFrom([battery('V1', 9, 'p', 'n'), resistor('R1', 100, 'p', 'm'), resistor('R2', 220, 'm', 'n'), { ...lamp('R3', 6, 3, 'm', 'n'), id: 'other' }])
  expect(groupChanges(original, changesBetween(original, after))).toHaveLength(1)
})

test('swapped names go together', () => {
  const after = circuitFrom(original.components.map((part) => ({ ...part, name: part.name === 'R2' ? 'R3' : part.name === 'R3' ? 'R2' : part.name })))
  expect(groupChanges(original, changesBetween(original, after))).toHaveLength(1)
})

test('an ID used again for another kind of part is a removal and an addition', () => {
  const after = circuitFrom(original.components.map((part) => (part.id === 'R3' ? { ...toggle('S9', true, 'm', 'n'), id: 'R3' } : part)))
  expect(changesBetween(original, after).map(({ kind }) => kind)).toEqual(['remove', 'add'])
})

test('a resistor described from its other end is unchanged, but a battery turned round is not', () => {
  const turn = (id: string) => circuitFrom(original.components.map((part) => (part.id === id ? { ...part, terminals: { a: part.terminals.b, b: part.terminals.a } } : part)))
  expect(changesBetween(original, turn('R1'))).toEqual([])
  expect(changesBetween(original, turn('V1'))).toMatchObject([{ kind: 'rewire', componentId: 'V1' }])
})

test('new names for the same points are not a change', () => {
  const rename = { p: 'top', m: 'middle', n: 'bottom' } as Readonly<Record<string, string>>
  const after = circuitFrom(original.components.map((part) => ({ ...part, terminals: { a: rename[part.terminals.a] ?? '', b: rename[part.terminals.b] ?? '' } })))
  expect(changesBetween(original, after)).toEqual([])
})

describe('random pairs of circuits', () => {
  /** A second circuit that shares some parts with the first, some of them changed, moved or removed. */
  const anyPair = fc.tuple(anyCircuit, anyCircuit, fc.array(fc.nat(3), { minLength: 24, maxLength: 24 })).map(([before, other, choices]) => {
    const kept = before.components.filter((_, index) => choices[index] !== 0).map((part, index): Component => {
      const change = choices[12 + index]
      if (change === 0) return { ...part, terminals: { ...part.terminals, a: 'q' } }
      return change === 1 && part.kind === 'resistor' ? { ...part, ohms: 7 } : part
    })
    const added = other.components.slice(0, 4).filter(({ id }) => !kept.some((part) => part.id === id))
    return [before, circuitFrom([...kept, ...added])] as const
  })
  const looseEnds = (circuit: Circuit) =>
    circuit.nets.flatMap(({ id }) => {
      const [only, ...others] = terminalsOnNet(circuit, id)
      return only && others.length === 0 ? [`${only.componentId}.${only.terminal}`] : []
    })

  test('applying every change gives the new circuit', async () => {
    await fc.assert(fc.property(anyPair, ([before, after]) => {
      const aligned = align(before, after, sameId(before)).circuit
      const result = applyChanges(before, diff(before, aligned))
      expect(diff(result, aligned)).toEqual([])
      if (after.components.length < 9) expect(sameCircuit(result, after)).toBe(true)
    }), { numRuns: 1500 })
  })

  test('any choice of groups gives a valid circuit, with no loose end that neither circuit had', async () => {
    await fc.assert(fc.property(anyPair, fc.array(fc.boolean(), { minLength: 30, maxLength: 30 }), ([before, after], ticks) => {
      const aligned = align(before, after, sameId(before)).circuit
      const groups = groupChanges(before, diff(before, aligned))
      const result = applyChanges(before, groups.filter((_, index) => ticks[index]).flat())
      expect(validate(result)).toEqual([])
      const allowed = [...looseEnds(before), ...looseEnds(aligned)]
      expect(looseEnds(result).filter((end) => !allowed.includes(end))).toEqual([])
    }), { numRuns: 3000 })
  })
})
