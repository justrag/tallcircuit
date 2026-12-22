import { expect, test } from 'vitest'
import { emptyDocument, type CircuitDocument } from '#/domain/document'
import { addPart } from '#/domain/edit'
import { LIMITS } from '#/domain/validate'
import { exampleDocument } from '#/testing/documents'
import { loadDraft, loadProjectDraft, removeDraft, removeProjectDraft, saveDraft, saveProjectDraft, type TextStorage } from './draftStorage'

const memory = (): TextStorage => {
  const items = new Map<string, string>()
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value) }, removeItem: (key) => { items.delete(key) } }
}
const containing = (text: string): TextStorage => ({ getItem: () => text, setItem: () => undefined, removeItem: () => undefined })

test('a draft comes back exactly as it was saved, separately for each circuit', () => {
  const storage = memory()
  const document = exampleDocument('bridge')
  expect(saveDraft(storage, 'bridge', document)).toBe(true)
  expect(loadDraft(storage, 'bridge')).toEqual(document)
  expect(loadDraft(storage, 'new')).toBeUndefined()
})

test('a circuit with too many parts to solve is still kept', () => {
  const storage = memory()
  const document = Array.from({ length: LIMITS.parts + 1 }).reduce<CircuitDocument>(
    (current) => addPart(current, 'resistor', { x: 0, y: 0 }).document, emptyDocument,
  )
  saveDraft(storage, 'new', document)
  expect(loadDraft(storage, 'new')?.circuit.components).toHaveLength(LIMITS.parts + 1)
})

test.each([
  ['damaged text', '{"circuit":'],
  ['another shape', '{"circuit":{"schemaVersion":2}}'],
  ['a part with no place', JSON.stringify({ ...exampleDocument('bridge'), placement: { parts: {}, wires: {} } })],
  ['an impossible value', JSON.stringify(exampleDocument('bridge')).replace('"ohms":50', '"ohms":-50')],
])('ignores a draft with %s', (_, text) => {
  expect(loadDraft(containing(text), 'bridge')).toBeUndefined()
})

test('reports when the browser refuses to store or read', () => {
  const refuse = () => { throw new DOMException('Blocked', 'SecurityError') }
  const blocked: TextStorage = { getItem: refuse, setItem: refuse, removeItem: refuse }
  expect(saveDraft(blocked, 'new', emptyDocument)).toBe(false)
  expect(loadDraft(blocked, 'new')).toBeUndefined()
  expect(() => { removeDraft(blocked, 'new') }).not.toThrow()
})

test('unsaved changes to a project keep the revision they were made to, until they are removed', () => {
  const storage = memory()
  const draft = { revision: 4, document: exampleDocument('bridge') }
  saveProjectDraft(storage, 'p1', draft)
  expect(loadProjectDraft(storage, 'p1')).toEqual(draft)
  expect(loadProjectDraft(storage, 'p2')).toBeUndefined()
  removeProjectDraft(storage, 'p1')
  expect(loadProjectDraft(storage, 'p1')).toBeUndefined()
})

test.each(['null', '7', '{"revision":1}', JSON.stringify({ revision: 'x', document: emptyDocument })])('ignores the damaged project draft %s', (text) => {
  expect(loadProjectDraft(containing(text), 'p1')).toBeUndefined()
})
