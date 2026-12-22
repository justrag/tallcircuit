import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { USAGE_LIMITS, type Caller } from '#/application/usage'
import { testDatabase } from '#/testing/database'
import { exampleDocument } from '#/testing/documents'
import { cleanUp } from './cleanUp'
import { projectsIn } from './projects'
import { aiRequests, newGuests, projects, session, user } from './schema'
import { usageIn } from './usage'

let database: Awaited<ReturnType<typeof testDatabase>>
beforeAll(async () => { database = await testDatabase() }, 30_000)
afterAll(async () => { await database.$client.close() })
beforeEach(async () => { for (const table of [aiRequests, newGuests, user]) await database.delete(table) })

const ago = (time: string) => sql`now() - ${time}::interval`
const addUser = async (id: string, { isAnonymous = true, age = '0 days' } = {}) => {
  await database.insert(user).values({ id, name: id, email: id, emailVerified: false, isAnonymous, createdAt: ago(age), updatedAt: ago(age) })
}
const guest = (userId: string | undefined, address = 'home'): Caller => ({ userId, isGuest: true, address })
const reserve = (caller: Caller, limits = USAGE_LIMITS, amount = 10) => usageIn(database).reserve(caller, amount, limits)
const use = async (caller: Caller, cost = 1) => {
  const reserved = await reserve(caller)
  if (!reserved.ok) throw new Error(reserved.error)
  await usageIn(database).settle(reserved.value, cost)
}

test('a guest has 10 requests, and someone signed in has more', async () => {
  await addUser('a')
  for (let count = 0; count < 10; count++) await use(guest('a'))
  expect(await reserve(guest('a'))).toEqual({ ok: false, error: 'too-many' })
  expect(await reserve({ ...guest('a'), isGuest: false })).toMatchObject({ ok: true })
})

test('requests count for 24 hours', async () => {
  await addUser('a')
  await database.insert(aiRequests).values(Array.from({ length: 10 }, () => ({ userId: 'a', address: 'home', cost: 250_000, startedAt: ago('25 hours') })))
  expect(await reserve(guest('a'))).toMatchObject({ ok: true })
})

test('one request at once, until it ends or must have been lost', async () => {
  await addUser('a')
  await reserve(guest('a'))
  expect(await reserve(guest('a'))).toEqual({ ok: false, error: 'busy' })
  await database.update(aiRequests).set({ startedAt: ago('4 minutes') })
  expect(await reserve(guest('a'))).toMatchObject({ ok: true })
})

test('new visitors cannot avoid the limit of their address', async () => {
  for (let count = 0; count < USAGE_LIMITS.addressRequests; count++) await use(guest(undefined))
  expect(await reserve(guest(undefined))).toEqual({ ok: false, error: 'address' })
  expect(await reserve(guest(undefined, 'elsewhere'))).toMatchObject({ ok: true })
})

test('the budget counts reserved money, then the real cost', async () => {
  const limits = { ...USAGE_LIMITS, budget: 25 }
  const first = await reserve(guest(undefined, 'a'), limits)
  await reserve(guest(undefined, 'b'), limits)
  expect(await reserve(guest(undefined, 'c'), limits)).toEqual({ ok: false, error: 'budget' })
  if (first.ok) await usageIn(database).settle(first.value, 2)
  expect(await reserve(guest(undefined, 'c'), limits)).toMatchObject({ ok: true })
})

test('a request that cost nothing does not count', async () => {
  await addUser('a')
  for (let count = 0; count < 12; count++) await use(guest('a'), 0)
  expect(await database.$count(aiRequests)).toBe(0)
})

test('deleting an account does not free the money it spent', async () => {
  await addUser('a')
  await use(guest('a'), 250_000)
  await database.delete(user)
  expect(await reserve(guest(undefined, 'elsewhere'))).toEqual({ ok: false, error: 'budget' })
})

test('one address can make a limited number of guests', async () => {
  const limits = { ...USAGE_LIMITS, newGuestsPerAddress: 2 }
  const count = (address: string) => usageIn(database).countNewGuest(address, limits)
  expect([await count('home'), await count('home'), await count('home'), await count('elsewhere')]).toEqual([true, true, false, true])
})

test('cleaning up deletes only guests who can no longer come back', async () => {
  const addSession = (userId: string, expiresAt: ReturnType<typeof ago>) =>
    database.insert(session).values({ id: userId, token: userId, userId, expiresAt, createdAt: ago('40 days'), updatedAt: ago('40 days') })
  await addUser('gone', { age: '40 days' })
  await addSession('gone', ago('1 day'))
  await addUser('active', { age: '40 days' })
  await addSession('active', ago('-10 days'))
  await addUser('new')
  await addUser('account', { age: '400 days', isAnonymous: false })
  for (const owner of ['gone', 'active', 'account']) await projectsIn(database).create(owner, owner, exampleDocument('bridge'), [])

  expect(await cleanUp(database)).toEqual({ guests: 1 })
  expect((await database.select().from(user)).map(({ id }) => id).toSorted()).toEqual(['account', 'active', 'new'])
  expect((await database.select().from(projects)).map(({ ownerId }) => ownerId).toSorted()).toEqual(['account', 'active'])
})

test('cleaning up removes codes for addresses after 7 days', async () => {
  await database.insert(newGuests).values([{ address: 'old', createdAt: ago('8 days') }, { address: 'recent', createdAt: ago('6 days') }])
  await database.insert(aiRequests).values([
    { address: 'old', cost: 1, startedAt: ago('8 days') }, { address: 'recent', cost: 1, startedAt: ago('6 days') }, { address: 'older', cost: 1, startedAt: ago('91 days') },
  ])
  await cleanUp(database)
  expect((await database.select().from(newGuests)).map(({ address }) => address)).toEqual(['recent'])
  expect((await database.select().from(aiRequests)).map(({ address }) => address).toSorted()).toEqual([null, 'recent'].toSorted())
})
