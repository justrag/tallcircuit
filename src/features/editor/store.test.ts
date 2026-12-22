import { expect, test } from 'vitest'
import { exampleDocument } from '#/testing/documents'
import { followUp } from '#/testing/followUp'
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

test('a review changes nothing until it is accepted, and then undo takes it back in one step', () => {
  const store = createEditorStore(followUp.before)
  const { actions } = store.getState()
  actions.propose(followUp.after)
  expect(store.getState().history.present).toBe(followUp.before)
  actions.cancelReview()
  expect(store.getState().review).toBeUndefined()
  expect(store.getState().history).toMatchObject({ past: [], present: followUp.before })

  actions.propose(followUp.after)
  actions.toggleDecision(1)
  actions.acceptReview()
  expect(store.getState().history.present.circuit.components.map(({ name }) => name)).toEqual(['V1', 'R1', 'R2', 'R3'])
  expect(store.getState().history.present.circuit.components[0]).toMatchObject({ volts: 12 })
  actions.undo()
  expect(store.getState().history.present).toBe(followUp.before)
})
