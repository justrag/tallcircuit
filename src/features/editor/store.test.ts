import { expect, test } from 'vitest'
import { exampleDocument } from '#/testing/documents'
import { createEditorStore, currentSolution, isAnswerCurrent } from './store'

const open = (id: 'bypass' | 'series-parallel') => {
  const store = createEditorStore(exampleDocument(id))
  return { store, actions: store.getState().actions, solution: () => currentSolution(store.getState()) }
}

test('moving a part keeps results current, and changing a value does not', () => {
  const { store, actions, solution } = open('series-parallel')
  actions.solve()
  actions.move(new Map([['R1', { x: 600, y: 0 }]]))
  expect(solution()).toBeDefined()
  actions.setValue('R1', { kind: 'resistor', ohms: 5 })
  expect(solution()).toBeUndefined()
  actions.undo()
  expect(isAnswerCurrent(store.getState())).toBe(true)
})

test('a switch solves again only if the results were current', () => {
  const { actions, solution } = open('bypass')
  actions.toggleSwitch('S1')
  expect(solution()).toBeUndefined()
  actions.solve()
  const before = solution()?.parts.get('L1')?.amps
  actions.toggleSwitch('S1')
  expect(solution()?.parts.get('L1')?.amps).not.toBe(before)
})

test('deleting a part and its selected wire together is one undo step', () => {
  const { store, actions } = open('series-parallel')
  const before = store.getState().history.present
  actions.select({ parts: ['R3'], wires: [{ componentId: 'R3', terminal: 'a' }, { componentId: 'R2', terminal: 'a' }] })
  actions.deleteSelection()
  expect(store.getState().history.present.circuit.components).toHaveLength(3)
  expect(store.getState().selection).toEqual({ parts: [], wires: [] })
  actions.undo()
  expect(store.getState().history.present).toBe(before)
})
