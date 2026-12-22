import { expect, test } from 'vitest'
import { createCircuit, createCircuitInput } from '#/application/createCircuit'
import { proposeChanges, proposeChangesInput } from '#/application/proposeChanges'
import { changeCases } from './changes'
import { creationCases } from './creation'
import { faultIn } from './grade'
import recorded from './recorded-haiku.json'

const answers: Readonly<Record<string, { readonly call?: unknown; readonly text: string }>> = recorded.answers

test.each(Object.entries(answers))('recorded Haiku answer: %s', (id, { call, text }) => {
  const item = creationCases.find((candidate) => candidate.id === id)
  if (!item) throw new Error(`No case called ${id}`)
  const drawn = call === undefined ? undefined : createCircuit(createCircuitInput.parse(call))
  expect(drawn?.ok === false ? drawn.error : []).toEqual([])
  expect(faultIn(item, { circuit: drawn?.ok ? drawn.value : undefined, text })).toBeUndefined()
})

const changes: typeof answers = recorded.changes
test.each(Object.entries(changes))('recorded Haiku change: %s', (id, { call, text }) => {
  const item = changeCases.find((candidate) => candidate.id === id)
  if (!item) throw new Error(`No case called ${id}`)
  const changed = call === undefined ? undefined : proposeChanges(item.before, proposeChangesInput.parse(call))
  expect(changed?.ok === false ? changed.error : []).toEqual([])
  expect(faultIn(item, { circuit: changed?.ok ? changed.value : undefined, text })).toBeUndefined()
})

test('the grader rejects wrong answers', () => {
  const item = (id: string) => creationCases.filter((candidate) => candidate.id === id)
  const bridge = createCircuit(createCircuitInput.parse(answers['bridge']?.call))
  if (!bridge.ok) throw new Error('The recorded bridge is not valid')
  item('nested').forEach((nested) => { expect(faultIn(nested, { circuit: bridge.value, text: '' })).toBe('drew a different circuit') })
  item('capacitor').forEach((capacitor) => {
    expect(faultIn(capacitor, { circuit: bridge.value, text: 'capacitor' })).toMatch(/instead of replying/)
    expect(faultIn(capacitor, { circuit: undefined, text: 'Sorry.' })).toMatch(/did not mention/)
  })
})
