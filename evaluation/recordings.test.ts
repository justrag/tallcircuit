import { expect, test } from 'vitest'
import { recordings } from '../src/application/recordings'
import { changeCases } from './changes'
import { creationCases } from './creation'
import recorded from './recorded-haiku.json'

test('the recordings in the app are the real answers, word for word', () => {
  const real = [
    ...Object.entries(recorded.answers).map(([id, answer]) => ({ prompt: creationCases.find((item) => item.id === id)?.prompt, ...answer })),
    ...Object.entries(recorded.changes).map(([id, answer]) => ({ prompt: changeCases.find((item) => item.id === id)?.prompt, ...answer })),
  ]
  for (const step of recordings.flatMap(({ steps }) => steps)) expect(real).toContainEqual(step)
})
