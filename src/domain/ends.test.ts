import { expect, test } from 'vitest'
import { battery, resistor } from '#/testing/circuits'
import { circuitFrom } from './circuit'
import { connect, disconnect, documentFrom } from './edit'
import { connectionsOf, endsOf, nextEnd } from './ends'

const document = documentFrom(
  circuitFrom([battery('V1', 9, 'p', 'q'), resistor('R1', 100, 'p', 'r'), resistor('R2', 100, 's', 't')]),
  { V1: { x: 0, y: 0, rotation: 0 }, R1: { x: 240, y: 0, rotation: 180 }, R2: { x: 480, y: 0, rotation: 90 } },
)
const texts = (ends: readonly { readonly text: string }[]) => ends.map(({ text }) => text)

test('ends are named by where they are drawn, and a battery by its poles', () => {
  expect(texts(endsOf(document))).toEqual(['V1, + side', 'V1, − side', 'R1, bottom end', 'R1, top end', 'R2, right end', 'R2, left end'])
})

test('says what an end is joined to and what it could be joined to, its own part last', () => {
  const { joined, available } = connectionsOf(document, { componentId: 'V1', terminal: 'a' })
  expect(texts(joined)).toEqual(['R1, bottom end'])
  expect(texts(available)).toEqual(['R1, top end', 'R2, right end', 'R2, left end', 'V1, − side'])
})

test('connecting and disconnecting show up straight away', () => {
  const [from, to] = [{ componentId: 'V1', terminal: 'b' }, { componentId: 'R2', terminal: 'a' }] as const
  const joined = connect(document, from, to)
  expect(texts(connectionsOf(joined, from).joined)).toEqual(['R2, right end'])
  expect(connectionsOf(disconnect(joined, from), from).joined).toEqual([])
})

test('offers a loose end first, on the chosen part if there is one', () => {
  expect(nextEnd(document)?.text).toBe('V1, − side')
  expect(nextEnd(document, 'R1')?.text).toBe('R1, top end')
  expect(nextEnd(documentFrom(circuitFrom([]), {}))).toBeUndefined()
})
