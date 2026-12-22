import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { aiRequests, user } from '#/adapters/drizzle/schema'
import { usageIn } from '#/adapters/drizzle/usage'
import { USAGE_LIMITS, type UsageLimits } from '#/application/usage'
import { battery, resistor } from '#/testing/circuits'
import { testDatabase } from '#/testing/database'
import { fakeModel, type FakeStep } from '#/testing/fakeModel'
import { circuitFrom } from '#/domain/circuit'
import { createAccounts } from './auth'
import { handleChat } from './chat'
import { createGate, createNewGuest } from './gate'

let database: Awaited<ReturnType<typeof testDatabase>>
beforeAll(async () => { database = await testDatabase() }, 30_000)
afterAll(async () => { await database.$client.close() })
afterEach(() => { vi.restoreAllMocks() })
beforeEach(async () => { for (const table of [aiRequests, user]) await database.delete(table) })

const gateWith = (limits: Partial<UsageLimits> = {}) => {
  const parts = {
    usage: usageIn(database), limits: { ...USAGE_LIMITS, ...limits }, addressOf: () => 'home',
    accounts: createAccounts(database, { secret: 'x'.repeat(32), appUrl: 'http://localhost:3000' }),
  }
  return createGate({ ...parts, newGuest: createNewGuest(parts), model: 'claude-haiku-5-5' })
}
const ask = async (gate: ReturnType<typeof gateWith>, { cookie = '', body = {}, steps = [{ text: 'Hello' }] as [FakeStep, ...FakeStep[]] } = {}) => {
  const request = new Request('http://localhost/api/chat', { method: 'POST', headers: { cookie }, body: JSON.stringify({ messages: [{ role: 'user', text: 'hi' }], ...body }) })
  const response = await handleChat(request, () => ({ model: fakeModel(...steps), gate }))
  const text = await response.text()
  return { status: response.status, text, cookie: response.headers.getSetCookie().map((sent) => sent.split(';')[0]).join('; ') }
}

test('the first request creates a guest, who is known the next time', async () => {
  const gate = gateWith()
  const first = await ask(gate)
  expect(first.status).toBe(200)
  await ask(gate, { cookie: first.cookie })
  const [guest] = await database.select().from(user)
  expect(await database.$count(user)).toBe(1)
  expect((await database.select().from(aiRequests)).map(({ userId }) => userId)).toEqual([guest?.id, guest?.id])
})

test('what was reserved is replaced by what was used', async () => {
  await ask(gateWith())
  const [request] = await database.select().from(aiRequests)
  expect(request?.finishedAt).not.toBeNull()
  expect(request?.cost).toBeLessThan(100)
})

test('over the limit, the answer says what still works', async () => {
  const gate = gateWith({ guestRequests: 1 })
  const { cookie } = await ask(gate)
  const refused = await ask(gate, { cookie })
  expect(refused.status).toBe(429)
  expect(refused.text).toContain('used all 1 AI requests')
  expect(refused.text).toContain('You can still draw')
})

test('refused visitors leave nothing behind', async () => {
  expect((await ask(gateWith({ budget: 0 }))).status).toBe(429)
  expect((await ask(gateWith({ newGuestsPerAddress: 0 }))).status).toBe(429)
  expect([await database.$count(user), await database.$count(aiRequests)]).toEqual([0, 0])
})

test('a request that cannot be answered does not count', async () => {
  const looseEnd = { ...circuitFrom([battery('V1', 9, 'p', 'n'), resistor('R1', 1, 'p', 'n')]), nets: [] }
  expect((await ask(gateWith(), { body: { circuit: looseEnd } })).status).toBe(400)
  expect(await database.$count(aiRequests)).toBe(0)
})

const finished = async () => {
  await vi.waitFor(async () => { expect(await database.select().from(aiRequests)).not.toContainEqual(expect.objectContaining({ finishedAt: null })) })
  return database.select().from(aiRequests)
}

test('a cancelled request is charged for what it may have used, and the next one can start', async () => {
  const gate = gateWith()
  const controller = new AbortController()
  const request = new Request('http://localhost/api/chat', { method: 'POST', signal: controller.signal, body: JSON.stringify({ messages: [{ role: 'user', text: 'hi' }] }) })
  const endless = fakeModel({ text: 'Hello' })
  endless.doStream = () => Promise.resolve({ stream: new ReadableStream({ start: (stream) => { stream.enqueue({ type: 'stream-start', warnings: [] }) } }) })
  await handleChat(request, () => ({ model: endless, gate }))
  controller.abort()
  expect((await finished())[0]?.cost).toBeGreaterThan(0)
})

test('a request that the AI refused outright does not count', async () => {
  vi.spyOn(console, 'error').mockReturnValue()
  await ask(gateWith(), { steps: [{ error: 'overloaded' }] })
  await vi.waitFor(async () => { expect(await database.$count(aiRequests)).toBe(0) })
}, 20_000)

test('another site cannot use up the requests of its visitors', async () => {
  const request = new Request('http://localhost/api/chat', { method: 'POST', headers: { 'sec-fetch-site': 'cross-site' }, body: '{}' })
  expect((await handleChat(request, () => ({ model: fakeModel({ text: '' }), gate: gateWith() }))).status).toBe(403)
})
