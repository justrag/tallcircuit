import { expect, test } from 'vitest'
import { battery, lamp, resistor } from '#/testing/circuits'
import { exampleDocument } from '#/testing/documents'
import { followUp } from '#/testing/followUp'
import { circuitFrom, type Component } from './circuit'
import { labelBox, symbolBox, type CircuitDocument } from './document'
import { moveParts, removeParts, renamePart, setValue } from './edit'
import { boxesOverlap } from './geometry'
import { compareVersions, startReview, toggleDecision } from './review'

const { before, after } = followUp

test('a review shows every change and leaves the document alone', () => {
  const { preview, highlights, decisions } = startReview(before, after)
  expect(decisions.map(({ texts }) => texts.map(({ name, label }) => `${label} ${name}`))).toEqual([['Changed V1'], ['Rewired R3', 'New S1']])
  expect([...highlights.marks]).toEqual([
    ['V1', { kind: 'changed', text: 'was 9 V' }], ['R3', { kind: 'changed', text: 'rewired' }], ['S1', { kind: 'new', text: 'new' }],
  ])
  expect(highlights.rewired).toHaveLength(3)
  expect(preview.placement.parts).toMatchObject(before.placement.parts)
})

test('switching off every change gives back the very same document', () => {
  const none = toggleDecision(toggleDecision(startReview(before, after), 0), 1)
  expect(none.preview).toBe(before)
  expect(none.highlights.marks.size + none.highlights.rewired.length).toBe(0)
  expect(toggleDecision(toggleDecision(none, 0), 1).preview).toEqual(startReview(before, after).preview)
})

const end = (name: string, terminal: 'a' | 'b') => before.circuit.components.find((part) => part.name === name)?.terminals[terminal] ?? ''
const swapped = circuitFrom([...before.circuit.components.filter(({ id }) => id !== 'R3'), lamp('L1', 6, 3, end('R3', 'a'), end('R3', 'b'))])
const overlaps = ({ placement }: CircuitDocument) => {
  const all = Object.values(placement.parts).map((part) => [symbolBox(part), labelBox(part)])
  return all.some((boxes, index) => all.slice(index + 1).some((others) => boxes.some((box) => others.some((other) => boxesOverlap(box, other)))))
}

test('a replacement takes the old place, unless the old part is kept', () => {
  const review = startReview(before, swapped)
  expect(review.highlights.marks.get('L1')).toEqual({ kind: 'new', text: 'replaces R3' })
  expect(review.highlights.removed).toEqual([])
  const keepBoth = toggleDecision(review, review.decisions.findIndex(({ texts }) => texts[0]?.label === 'Removed'))
  expect(Object.keys(keepBoth.preview.placement.parts)).toHaveLength(5)
  expect(overlaps(keepBoth.preview)).toBe(false)
})

test('a removed part stays visible where it was', () => {
  const { highlights } = startReview(before, circuitFrom(before.circuit.components.filter(({ id }) => id !== 'R3')))
  expect(highlights.removed).toMatchObject([{ component: { name: 'R3' }, place: before.placement.parts['R3'] }])
})

test('comparing versions points at parts by the IDs of the newer one', () => {
  const edited = renamePart(setValue(removeParts(before, ['R3']), 'R1', { kind: 'resistor', ohms: 47 }), 'R2', 'Heater')
  const { texts, highlights } = compareVersions(before, edited)
  expect(texts.map(({ name, details }) => [name, ...details])).toEqual([['R1', '100 Ω → 47 Ω'], ['R2', 'name: R2 → Heater'], ['R3', 'resistor, 330 Ω']])
  expect([...highlights.marks.keys()]).toEqual(['R1', 'R2'])
  // The same ID now belongs to a part of another kind.
  const reused: Component = { ...lamp('L1', 6, 3, end('R3', 'a'), end('R3', 'b')), id: 'R3' }
  const next = { ...before, circuit: { ...before.circuit, components: before.circuit.components.map((part) => (part.id === 'R3' ? reused : part)) } }
  expect(compareVersions(before, next).highlights.marks.get('R3')).toEqual({ kind: 'new', text: 'replaces R3' })
})

test('moving parts is not a change', () => {
  expect(compareVersions(before, moveParts(before, new Map([['V1', { x: -240, y: 0 }]]))).texts).toEqual([])
})

test('a full circuit can be reviewed quickly', () => {
  const bridge = exampleDocument('bridge')
  const big = Array.from({ length: 97 }, (_, index) => resistor(`X${index}`, 10, index % 7 === 0 ? 'p' : `x${index}`, `x${index + 1}`))
  const many = circuitFrom([battery('V9', 9, 'p', 'x97'), ...big])
  const started = performance.now()
  const review = startReview({ circuit: circuitFrom([]), placement: { parts: {}, wires: {} } }, many)
  toggleDecision(review, 0)
  expect(performance.now() - started).toBeLessThan(15_000)
  expect(startReview(bridge, bridge.circuit).decisions).toEqual([])
}, 30_000)
