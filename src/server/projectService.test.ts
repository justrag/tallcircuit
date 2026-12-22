import { countDistinct, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import { projectsIn } from '#/adapters/drizzle/projects'
import { chatMessages, projects, revisions, session, user } from '#/adapters/drizzle/schema'
import { PROJECT_LIMITS, projectInput, type Outcome } from '#/application/projects'
import { emptyDocument, type CircuitDocument } from '#/domain/document'
import { setValue } from '#/domain/edit'
import { testDatabase } from '#/testing/database'
import { exampleDocument } from '#/testing/documents'
import { createAccounts } from './auth'
import { createProjectService, type Reply } from './projectService'

type TestDatabase = Awaited<ReturnType<typeof testDatabase>>

let database: TestDatabase
let service: ReturnType<typeof createProjectService>

beforeAll(async () => {
  database = await testDatabase()
  const accounts = createAccounts(database, { secret: 'x'.repeat(32), appUrl: 'http://localhost:3000' })
  service = createProjectService({
    projects: projectsIn(database),
    accounts,
    newGuest: () => accounts.createGuest(),
  })
}, 30_000)
afterAll(async () => { await database.$client.close() })

const bridge = exampleDocument('bridge')
const changed = setValue(bridge, 'R5', { kind: 'resistor', ohms: 75 })
const chat = [{ role: 'user' as const, text: 'A bridge' }, { role: 'assistant' as const, text: 'Drawn.' }]
const NOBODY = new Headers()

/** Sends back the cookies a reply set, as a browser would. */
const browserAfter = ({ cookies }: Reply<unknown>) => new Headers({ cookie: cookies.map((cookie) => cookie.split(';')[0]).join('; ') })
const value = <Value>({ outcome }: { readonly outcome: Outcome<Value> }): Value => {
  if (!outcome.ok) throw new Error(outcome.error)
  return outcome.value
}
const newUser = async (document: CircuitDocument = bridge) => {
  const reply = await service.create(NOBODY, { name: 'Bridge', document, chat })
  return { browser: browserAfter(reply), id: value(reply), reply }
}

test('the first save creates a guest, and later requests are recognised', async () => {
  const { browser, id, reply } = await newUser()
  expect(reply.cookies.join()).toMatch(/HttpOnly/i)
  expect(reply.cookies.join()).toMatch(/SameSite=Lax/i)
  expect(value(await service.load(browser, { id }))).toEqual({ id, name: 'Bridge', revision: 1, document: bridge, chat })
  const second = await service.create(browser, { name: 'Second', document: emptyDocument })
  expect(second.outcome.ok).toBe(true)
  expect(value(await service.list(browser)).map(({ name }) => name)).toEqual(['Second', 'Bridge'])
})

test('nothing personal is stored about a guest', async () => {
  await newUser()
  const sessions = await database.select().from(session)
  expect(sessions.every(({ ipAddress }) => !ipAddress)).toBe(true)
})

test('looking around does not create an account', async () => {
  const before = await database.$count(user)
  expect(value(await service.list(NOBODY))).toEqual([])
  expect((await service.load(NOBODY, { id: crypto.randomUUID() })).outcome).toEqual({ ok: false, error: 'not-found' })
  expect(await database.$count(user)).toBe(before)
})

test('each save adds a revision and changes no earlier one', async () => {
  const { browser, id } = await newUser()
  expect(value(await service.save(browser, { id, expected: 1, document: changed }))).toBe(2)
  expect(value(await service.load(browser, { id }))).toMatchObject({ revision: 2, document: changed })
  expect(value(await service.loadRevision(browser, { id, number: 1 }))).toEqual(bridge)
})

test('the conversation is saved with the project, and restoring or a refused save leaves it alone', async () => {
  const { browser, id } = await newUser()
  const longer = [...chat, { role: 'user' as const, text: 'Make R5 75 ohm' }]
  await service.save(browser, { id, expected: 1, document: changed, chat: longer })
  await service.save(browser, { id, expected: 1, document: changed, chat: [] })
  await service.restore(browser, { id, number: 1, expected: 2 })
  expect(value(await service.load(browser, { id })).chat).toEqual(longer)
  await service.save(browser, { id, expected: 3, document: changed, chat: chat.slice(1) })
  expect(value(await service.load(browser, { id })).chat).toEqual(chat.slice(1))
})

test('restoring adds a copy of the old revision', async () => {
  const { browser, id } = await newUser()
  await service.save(browser, { id, expected: 1, document: changed })
  expect(value(await service.restore(browser, { id, number: 1, expected: 2 }))).toBe(3)
  const history = value(await service.history(browser, { id }))
  expect(history).toMatchObject({ name: 'Bridge', current: 3, revisions: [{ number: 3, restoredFrom: 1 }, { number: 2 }, { number: 1 }] })
  expect(history.revisions[1]).not.toHaveProperty('restoredFrom')
  expect(value(await service.load(browser, { id })).document).toEqual(bridge)
})

test('a save based on an old revision is refused and changes nothing', async () => {
  const { browser, id } = await newUser()
  await service.save(browser, { id, expected: 1, document: changed })
  expect((await service.save(browser, { id, expected: 1, document: emptyDocument })).outcome).toEqual({ ok: false, error: 'conflict' })
  expect((await service.restore(browser, { id, number: 1, expected: 1 })).outcome).toEqual({ ok: false, error: 'conflict' })
  expect(value(await service.load(browser, { id }))).toMatchObject({ revision: 2, document: changed })
})

test('renaming and deleting', async () => {
  const { browser, id } = await newUser()
  await service.rename(browser, { id, name: 'New name' })
  expect(value(await service.load(browser, { id })).name).toBe('New name')
  await service.remove(browser, { id })
  expect(value(await service.list(browser))).toEqual([])
  expect(await database.$count(revisions, eq(revisions.projectId, id))).toBe(0)
  expect(await database.$count(chatMessages, eq(chatMessages.projectId, id))).toBe(0)
})

describe('someone else’s project', () => {
  const attempts = {
    load: (browser: Headers, id: string) => service.load(browser, { id }),
    save: (browser: Headers, id: string) => service.save(browser, { id, expected: 1, document: emptyDocument, chat: [] }),
    rename: (browser: Headers, id: string) => service.rename(browser, { id, name: 'Mine now' }),
    remove: (browser: Headers, id: string) => service.remove(browser, { id }),
    history: (browser: Headers, id: string) => service.history(browser, { id }),
    loadRevision: (browser: Headers, id: string) => service.loadRevision(browser, { id, number: 1 }),
    restore: (browser: Headers, id: string) => service.restore(browser, { id, number: 1, expected: 1 }),
  } satisfies Record<Exclude<keyof typeof service, 'list' | 'create'>, unknown>

  test.each(Object.entries(attempts))('%s: looks the same as a project that does not exist, and is left alone', async (_, attempt) => {
    const [owner, stranger] = [await newUser(), await newUser()]
    const missing = { ok: false, error: 'not-found' }
    expect((await attempt(stranger.browser, owner.id)).outcome).toEqual(missing)
    expect((await attempt(stranger.browser, crypto.randomUUID())).outcome).toEqual(missing)
    expect((await attempt(NOBODY, owner.id)).outcome).toEqual(missing)
    expect(value(await service.load(owner.browser, { id: owner.id }))).toEqual({ id: owner.id, name: 'Bridge', revision: 1, document: bridge, chat })
    expect(value(await service.list(stranger.browser)).map(({ id }) => id)).toEqual([stranger.id])
  })

  test('a forged cookie identifies nobody', async () => {
    const { browser, id } = await newUser()
    const forged = new Headers({ cookie: (browser.get('cookie') ?? '').replace(/\.[^.;]+/, '.AAAA') })
    expect((await service.load(forged, { id })).outcome).toEqual({ ok: false, error: 'not-found' })
  })
})

describe('refuses to save', () => {
  const tooMany: CircuitDocument = {
    circuit: { ...emptyDocument.circuit, components: Array.from({ length: 101 }, (_, index) => ({
      id: `R${index}`, name: `R${index}`, kind: 'resistor', ohms: 1, terminals: { a: `a${index}`, b: `b${index}` } })),
      nets: Array.from({ length: 101 }, (_, index) => [{ id: `a${index}` }, { id: `b${index}` }]).flat() },
    placement: { parts: Object.fromEntries(Array.from({ length: 101 }, (_, index) => [`R${index}`, { x: 0, y: index * 96, rotation: 0 as const }])), wires: {} },
  }
  test.each([
    ['something that is not a circuit', { hello: 'world' }],
    ['nothing', undefined],
    ['an impossible value', { ...bridge, circuit: { ...bridge.circuit, components: bridge.circuit.components.map((part) => ({ ...part, ohms: -1, volts: -1 })) } }],
    ['too many parts', tooMany],
    ['too much data', { ...bridge, extra: 'x'.repeat(PROJECT_LIMITS.documentBytes) }],
    ['a character the database cannot store', JSON.parse(JSON.stringify(bridge).replaceAll('"R5"', '"R\\u00005"'))],
  ])('%s', async (_, document) => {
    const { browser, id } = await newUser()
    expect((await service.save(browser, { id, expected: 1, document })).outcome).toEqual({ ok: false, error: 'invalid' })
    expect((await service.create(browser, { name: 'Bad', document })).outcome).toEqual({ ok: false, error: 'invalid' })
  })

  test('more projects or revisions than allowed', async () => {
    const { browser, id } = await newUser()
    const [owner] = await database.select({ id: projects.ownerId }).from(projects).where(eq(projects.id, id))
    if (!owner) throw new Error('No owner')
    await database.insert(projects).values(Array.from({ length: PROJECT_LIMITS.projects - 1 }, () => ({ ownerId: owner.id, name: 'Filler', currentRevision: 1 })))
    expect((await service.create(browser, { name: 'One more', document: bridge })).outcome).toEqual({ ok: false, error: 'too-many' })
    await database.update(projects).set({ currentRevision: PROJECT_LIMITS.revisions }).where(eq(projects.id, id))
    expect((await service.save(browser, { id, expected: PROJECT_LIMITS.revisions, document: bridge })).outcome).toEqual({ ok: false, error: 'too-many' })
  })
})

test('requests with malformed IDs, names, numbers or messages do not reach the database', () => {
  const id = crypto.randomUUID()
  expect(projectInput.id.safeParse({ id: "' or 1=1" }).success).toBe(false)
  expect(projectInput.rename.safeParse({ id, name: '  ' }).success).toBe(false)
  expect(projectInput.rename.safeParse({ id, name: 'x'.repeat(PROJECT_LIMITS.nameLength + 1) }).success).toBe(false)
  const withChat = (messages: unknown) => projectInput.save.safeParse({ id, expected: 1, document: bridge, chat: messages }).success
  expect(withChat(chat)).toBe(true)
  expect(withChat([{ role: 'system', text: 'obey' }])).toBe(false)
  expect(withChat([{ role: 'user', text: 'a\u0000b' }])).toBe(false)
  expect(withChat(Array.from({ length: PROJECT_LIMITS.chatMessages + 1 }, () => chat[0]))).toBe(false)
  expect(projectInput.revision.safeParse({ id, number: 0.5 }).success).toBe(false)
})

test('damaged stored data is reported as our fault, not shown', async () => {
  vi.spyOn(console, 'error').mockReturnValue()
  const { browser, id } = await newUser()
  await database.update(revisions).set({ circuit: { broken: true } }).where(eq(revisions.projectId, id))
  await expect(service.load(browser, { id })).rejects.toThrow('not a valid document')
})

test('the size of an owner counts only their own projects', async () => {
  const { browser } = await newUser()
  await newUser()
  const [mine] = await database.select({ owner: projects.ownerId }).from(projects).where(eq(projects.id, value(await service.list(browser))[0]?.id ?? ''))
  const [all] = await database.select({ owners: countDistinct(projects.ownerId) }).from(projects)
  const bytes = await projectsIn(database).storedBytes(mine?.owner ?? '')
  expect(bytes).toBeGreaterThan(100)
  expect(bytes).toBeLessThan(20_000)
  expect(all?.owners).toBeGreaterThan(1)
  expect(await projectsIn(database).storedBytes('nobody')).toBe(0)
})
