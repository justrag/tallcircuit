/** Requests at the same moment need a real server and many connections, which the in-memory database does not have. */
import { expect, test } from '@playwright/test'
import { drizzle } from 'drizzle-orm/node-postgres'
import * as schema from '../src/adapters/drizzle/schema'
import { usageIn } from '../src/adapters/drizzle/usage'
import { mostTokens } from '../src/application/chat'
import { costOf, USAGE_LIMITS } from '../src/application/usage'
import { createDatabase } from './createDatabase'
import { testDatabase } from './testDatabase'

test('many simultaneous requests cannot pass a limit together', async ({ browserName: _ }, { project }) => {
  test.skip(project.name === 'dark', 'Nothing here is visible, so one theme is enough.')
  const address = `${testDatabase}_limits`
  await createDatabase(address)
  const database = drizzle({ connection: { connectionString: address, max: 20 }, schema })
  const usage = usageIn(database)
  const reserve = (caller: { readonly userId?: string; readonly address: string }) =>
    usage.reserve({ userId: undefined, isGuest: true, ...caller }, amount, USAGE_LIMITS)
  const accepted = (results: readonly { readonly ok: boolean }[]) => results.filter(({ ok }) => ok).length
  const amount = costOf('claude-haiku-5-5', mostTokens)
  const fitting = Math.floor(USAGE_LIMITS.budget / amount)

  // Everyone at once, each from a different place.
  expect(accepted(await Promise.all(Array.from({ length: 100 }, (_item, index) => reserve({ address: `place ${index}` }))))).toBe(fitting)
  const [{ spent } = { spent: 0 }] = await database.select({ spent: schema.aiRequests.cost }).from(schema.aiRequests)
  expect(spent * fitting).toBeLessThanOrEqual(USAGE_LIMITS.budget)

  // One person clicking many times.
  await database.delete(schema.aiRequests)
  const now = new Date()
  await database.insert(schema.user).values({ id: 'one', name: 'one', email: 'one', emailVerified: false, createdAt: now, updatedAt: now })
  expect(accepted(await Promise.all(Array.from({ length: 50 }, () => reserve({ userId: 'one', address: 'home' }))))).toBe(1)
  // One place making many guests.
  expect((await Promise.all(Array.from({ length: 50 }, () => usage.countNewGuest('home', USAGE_LIMITS)))).filter(Boolean)).toHaveLength(USAGE_LIMITS.newGuestsPerAddress)
  await database.$client.end()
})
