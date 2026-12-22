import { expect, test } from 'vitest'
import { emptyDocument } from '#/domain/document'
import { exampleDocument } from '#/testing/documents'
import { createEditorStore } from '../editor/store'
import { isSaved, openSession, type Session } from './session'

const bridge = exampleDocument('bridge')
const bypass = exampleDocument('bypass')
const loaded = { revision: 3, document: bridge, chat: [{ role: 'user' as const, text: 'A bridge' }] }
const present = ({ store }: Session) => store.getState().history.present
const openAt = (revision: number, hasChanges: boolean): Session => {
  const store = createEditorStore(bypass)
  if (hasChanges) store.getState().actions.toggleSwitch('S1')
  return { store, revision, saved: bypass }
}

test('opens the saved version when there is nothing newer', () => {
  const session = openSession(loaded, undefined, undefined)
  expect(present(session)).toBe(bridge)
  expect(session.revision).toBe(3)
  expect(isSaved(session)).toBe(true)
})

test('unsaved changes from before a reload keep the revision they were based on', () => {
  const session = openSession(loaded, undefined, { revision: 2, document: emptyDocument })
  expect(present(session)).toBe(emptyDocument)
  expect(session.revision).toBe(2)
  expect(session.store.getState().chat).toBe(loaded.chat)
  expect(isSaved(session)).toBe(false)
})

test('an open editor stays, with its undo history', () => {
  const [unchanged, changed] = [openAt(3, false), openAt(3, true)]
  expect(openSession(loaded, unchanged, undefined)).toBe(unchanged)
  expect(openSession(loaded, changed, undefined)).toBe(changed)
})

test('a newer saved version replaces an open editor only if that loses nothing', () => {
  expect(present(openSession(loaded, openAt(2, false), undefined))).toBe(bridge)
  const changed = openAt(2, true)
  expect(openSession(loaded, changed, undefined)).toBe(changed)
})

test('undoing every change counts as saved', () => {
  const session = openAt(3, true)
  expect(isSaved(session)).toBe(false)
  session.store.getState().actions.undo()
  expect(isSaved(session)).toBe(true)
})
