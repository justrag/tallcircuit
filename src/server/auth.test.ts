import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { projectsIn } from '#/adapters/drizzle/projects'
import { account, aiRequests, projects, user } from '#/adapters/drizzle/schema'
import { testDatabase } from '#/testing/database'
import { exampleDocument } from '#/testing/documents'
import { createAccounts, type Accounts } from './auth'

const appUrl = 'http://localhost:3000'
let database: Awaited<ReturnType<typeof testDatabase>>
let accounts: Accounts

beforeAll(async () => {
  database = await testDatabase()
  accounts = createAccounts(database, { secret: 'x'.repeat(32), appUrl, providers: { github: { clientId: 'id', clientSecret: 'secret' } } })
}, 30_000)
afterAll(async () => { await database.$client.close() })
beforeEach(async () => { for (const table of [aiRequests, user]) await database.delete(table) })
afterEach(() => { vi.unstubAllGlobals() })

/** Answers as GitHub does, for one person. */
const pretendGitHub = (person: { readonly id: number; readonly name: string }) => {
  vi.stubGlobal('fetch', vi.fn((input: string | URL | Request) => {
    const address = input instanceof Request ? input.url : input.toString()
    if (address.includes('/access_token')) return Promise.resolve(Response.json({ access_token: 'github-token', token_type: 'bearer', scope: 'user:email' }))
    if (address.endsWith('/user/emails')) return Promise.resolve(Response.json([{ email: `${person.id}@example.com`, primary: true, verified: true }]))
    if (address.endsWith('/user')) return Promise.resolve(Response.json({ ...person, login: person.name, email: `${person.id}@example.com`, avatar_url: '' }))
    return Promise.reject(new Error(`Unexpected request to ${address}`))
  }))
}

/** Keeps cookies as a browser does. */
const withCookies = (browser: Headers, cookies: readonly string[]) => {
  const kept = new Map([...(browser.get('cookie')?.split('; ') ?? []), ...cookies.map((cookie) => cookie.split(';')[0] ?? '')].filter(Boolean).map((pair) => {
    const at = pair.indexOf('=')
    return [pair.slice(0, at), pair.slice(at + 1)] as const
  }))
  return new Headers({ cookie: [...kept].filter(([, value]) => value !== '').map(([name, value]) => `${name}=${value}`).join('; ') })
}

const comeBack = async (browser: Headers, query: Readonly<Record<string, string>>) => {
  const response = await accounts.finishSignIn(new Request(`${appUrl}/api/auth/callback/github?${new URLSearchParams(query).toString()}`, { headers: browser }))
  return { to: response.headers.get('location') ?? '', browser: withCookies(browser, response.headers.getSetCookie()) }
}
const leave = async (browser: Headers) => {
  const { url, cookies } = await accounts.startSignIn(browser, 'github')
  return { address: new URL(url), state: new URL(url).searchParams.get('state') ?? '', browser: withCookies(browser, cookies) }
}
const signIn = async (from: Headers) => {
  const { state, browser } = await leave(from)
  return comeBack(browser, { code: 'code', state })
}
const newGuest = async () => {
  const { user: guest, cookies } = await accounts.createGuest()
  const id = await projectsIn(database).create(guest.id, 'From a guest', exampleDocument('bridge'), [])
  await database.insert(aiRequests).values({ userId: guest.id, cost: 5 })
  return { id: guest.id, project: id, browser: withCookies(new Headers(), cookies) }
}

test('signing in moves the projects and usage of a guest, then deletes the guest', async () => {
  pretendGitHub({ id: 1, name: 'Ada' })
  const guest = await newGuest()
  const { address } = await leave(guest.browser)
  expect(address.origin).toBe('https://github.com')
  expect(address.searchParams.get('redirect_uri')).toBe(`${appUrl}/api/auth/callback/github`)

  const { to, browser } = await signIn(guest.browser)
  expect(to).toMatch(/\/projects$/)
  const { user: ada } = await accounts.identify(browser)
  expect(ada).toMatchObject({ name: 'Ada', isGuest: false })
  expect(await database.select({ owner: projects.ownerId }).from(projects)).toEqual([{ owner: ada?.id }])
  expect(await database.select({ user: aiRequests.userId }).from(aiRequests)).toEqual([{ user: ada?.id }])
  expect((await database.select().from(user)).map(({ id }) => id)).toEqual([ada?.id])
  expect((await accounts.identify(guest.browser)).user).toBeUndefined()
})

test('signing in on another device adds its projects to the same account', async () => {
  pretendGitHub({ id: 1, name: 'Ada' })
  await signIn((await newGuest()).browser)
  const { browser } = await signIn((await newGuest()).browser)
  const { user: ada } = await accounts.identify(browser)
  expect((await database.select().from(projects)).map(({ ownerId }) => ownerId)).toEqual([ada?.id, ada?.id])
  expect(await database.$count(user)).toBe(1)
})

test('nothing that opens the GitHub account is kept', async () => {
  pretendGitHub({ id: 1, name: 'Ada' })
  await signIn(new Headers())
  await signIn(new Headers())
  expect(await database.select().from(account)).toMatchObject([{ providerId: 'github', accessToken: null, refreshToken: null, idToken: null }])
})

test.each<[string, (state: string) => Readonly<Record<string, string>>]>([
  ['the person says no', (state) => ({ error: 'access_denied', state })],
  ['the request was not started here', () => ({ code: 'code', state: 'invented' })],
])('if %s, the guest and their projects stay', async (_, query) => {
  pretendGitHub({ id: 1, name: 'Ada' })
  const guest = await newGuest()
  const { state, browser: left } = await leave(guest.browser)
  const { to, browser } = await comeBack(left, query(state))
  expect(new URL(to, appUrl).pathname).toBe('/projects')
  expect(new URL(to, appUrl).searchParams.get('signIn')).toBe('failed')
  expect((await accounts.identify(browser)).user?.id).toBe(guest.id)
  expect(await database.select({ owner: projects.ownerId }).from(projects)).toEqual([{ owner: guest.id }])
})

test('someone else cannot finish a sign-in that was started in another browser', async () => {
  pretendGitHub({ id: 1, name: 'Mallory' })
  const { state } = await leave(new Headers())
  const victim = await newGuest()
  const { browser } = await comeBack(victim.browser, { code: 'code', state })
  expect((await accounts.identify(browser)).user?.id).toBe(victim.id)
})

test('signing out ends the session on the server too', async () => {
  pretendGitHub({ id: 1, name: 'Ada' })
  const { browser } = await signIn(new Headers())
  await accounts.signOut(browser)
  expect((await accounts.identify(browser)).user).toBeUndefined()
})
