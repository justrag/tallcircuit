import { expect, test } from 'vitest'
import { projectServiceFrom } from './setup'

test('saving is off without a database', () => {
  expect(projectServiceFrom({})).toBeUndefined()
  expect(projectServiceFrom({ DATABASE_URL: '' })).toBeUndefined()
})

test.each([undefined, '', 'short'])('a database without a proper secret is a setup mistake, not something to run with (%s)', (secret) => {
  expect(() => projectServiceFrom({ DATABASE_URL: 'postgresql://localhost/x', BETTER_AUTH_SECRET: secret })).toThrow('BETTER_AUTH_SECRET')
})
