import { expect, test } from 'vitest'
import { exampleDocument } from '#/testing/documents'
import { battery, lamp, resistor, toggle } from '#/testing/circuits'
import { circuitFrom, type Circuit, type Component } from './circuit'
import { labelBox, symbolBox, type CircuitDocument } from './document'
import { boxesOverlap } from './geometry'
import { placeNewParts, redraw } from './place'
import { emptyDocument } from './document'

const base = exampleDocument('series-parallel')
const netOf = (name: string, end: 'a' | 'b') => base.circuit.components.find((part) => part.name === name)?.terminals[end] ?? ''
const [mid, bottom, top] = [netOf('R3', 'a'), netOf('R3', 'b'), netOf('V1', 'a')]
const change = (update: (part: Component) => readonly Component[], ...added: readonly Component[]) =>
  circuitFrom([...base.circuit.components.flatMap(update), ...added])
const draw = (before: CircuitDocument, after: Circuit) => redraw(before, after, placeNewParts(before, after))

const cases = {
  'in series': change((part) => [part.name === 'R3' ? { ...part, terminals: { a: mid, b: 'x' } } : part], toggle('S1', false, 'x', bottom)),
  'in parallel': change((part) => [part], lamp('L1', 6, 3, mid, bottom)),
  'across the battery': change((part) => [part], resistor('R9', 1000, top, bottom)),
  'several at once': change((part) => [part], resistor('R7', 1, mid, 'y'), lamp('L1', 6, 3, 'y', 'z'), battery('V2', 1.5, 'z', bottom)),
}

test.each(Object.entries(cases))('a new part %s overlaps nothing, and old parts stay', (_, after) => {
  const { placement } = draw(base, after)
  expect(placement.parts).toMatchObject(base.placement.parts)
  expect(Object.keys(placement.parts)).toHaveLength(after.components.length)
  const boxes = Object.entries(placement.parts).map(([id, part]) => ({ id, boxes: [symbolBox(part), labelBox(part)] }))
  boxes.forEach((one, index) => boxes.slice(index + 1).forEach((other) => {
    expect(one.boxes.some((box) => other.boxes.some((second) => boxesOverlap(box, second))), `${one.id} and ${other.id}`).toBe(false)
  }))
})

test('a replacement takes the place of the old part', () => {
  const after = change((part) => (part.name === 'R3' ? [] : [part]), lamp('L1', 6, 3, mid, bottom))
  expect(placeNewParts(base, after)).toEqual({ L1: base.placement.parts['R3'] })
  const turned = change((part) => (part.name === 'R3' ? [] : [part]), lamp('L1', 6, 3, bottom, mid))
  expect(placeNewParts(base, turned)['L1']).toMatchObject({ rotation: 180 })
})

test('parts can be added to an empty canvas', () => {
  const after = circuitFrom([battery('V1', 9, 'p', 'n'), resistor('R1', 1, 'p', 'n')])
  expect(Object.keys(draw(emptyDocument, after).placement.parts)).toEqual(['V1', 'R1'])
})
