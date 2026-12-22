import { expect, test } from 'vitest'
import { record, redo, startHistory, undo } from './history'

test('undo and redo move through states', () => {
  const history = record(record(startHistory('a'), 'b'), 'c')
  expect(undo(history).present).toBe('b')
  expect(undo(undo(undo(history))).present).toBe('a')
  expect(redo(undo(history))).toEqual(history)
  expect(redo(history)).toEqual(history)
})
test('a new change after undo discards the undone states', () => {
  expect(redo(record(undo(record(startHistory('a'), 'b')), 'c')).present).toBe('c')
})
test('recording the same state adds no undo step', () => {
  const history = startHistory('a')
  expect(record(history, 'a')).toBe(history)
})
