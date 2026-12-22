import { betterAuth } from 'better-auth/minimal'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { anonymous } from 'better-auth/plugins'
import { eq } from 'drizzle-orm'
import type { Database } from '#/adapters/drizzle/projects'
import * as schema from '#/adapters/drizzle/schema'
import type { UserId } from '#/application/projects'
import type { ProviderName, Providers } from './settings'

const DAY = 24 * 60 * 60

type Settings = { readonly secret: string; readonly appUrl: string; readonly providers?: Providers }

export type User = { readonly id: UserId; readonly isGuest: boolean; readonly name: string }

/** Who is asking, and any cookies the browser must be sent. */
export type Visitor = { readonly user: User | undefined; readonly cookies: readonly string[] }

/** Works out who sent a request, creates guest accounts, and lets people sign in. */
export type Accounts = {
  readonly providers: readonly ProviderName[]
  readonly identify: (headers: Headers) => Promise<Visitor>
  readonly createGuest: () => Promise<Visitor & { readonly user: User }>
  /** Where to send the browser, so that GitHub or Google can confirm who it is. */
  readonly startSignIn: (headers: Headers, provider: ProviderName) => Promise<{ readonly url: string; readonly cookies: readonly string[] }>
  /** Handles the browser coming back from GitHub or Google. */
  readonly finishSignIn: (request: Request) => Promise<Response>
  readonly signOut: (headers: Headers) => Promise<readonly string[]>
}

const RETURN_TO = '/projects'
const RETURN_AFTER_ERROR = '/projects?signIn=failed'

/** Moves everything a guest has to the account they signed in to. */
const moveGuest = (database: Database, from: UserId, to: UserId) =>
  database.transaction(async (transaction) => {
    await transaction.update(schema.projects).set({ ownerId: to }).where(eq(schema.projects.ownerId, from))
    await transaction.update(schema.aiRequests).set({ userId: to }).where(eq(schema.aiRequests.userId, from))
  })

/** We only need to know who someone is, so what would give access to their GitHub or Google account is not kept. */
const withoutTokens = <Account extends object>(account: Account) =>
  Promise.resolve({ data: { ...account, accessToken: null, refreshToken: null, idToken: null } })

export const createAccounts = (database: Database, { secret, appUrl, providers = {} }: Settings): Accounts => {
  const auth = betterAuth({
    database: drizzleAdapter(database, { provider: 'pg', schema }),
    secret,
    baseURL: appUrl,
    session: { expiresIn: 30 * DAY, updateAge: DAY },
    socialProviders: providers,
    advanced: {
      useSecureCookies: appUrl.startsWith('https://'),
      // Addresses are personal data. Limits keep their own code for them, for a short time.
      ipAddress: { disableIpTracking: true },
    },
    databaseHooks: { account: { create: { before: withoutTokens }, update: { before: withoutTokens } } },
    plugins: [anonymous({ onLinkAccount: ({ anonymousUser, newUser }) => moveGuest(database, anonymousUser.user.id, newUser.user.id) })],
    onAPIError: { errorURL: `${appUrl}${RETURN_AFTER_ERROR}` },
    telemetry: { enabled: false },
  })
  return {
    providers: (['github', 'google'] as const).filter((name) => providers[name] !== undefined),
    identify: async (headers) => {
      const { response, headers: sent } = await auth.api.getSession({ headers, returnHeaders: true })
      const user = response && { id: response.user.id, isGuest: response.user.isAnonymous === true, name: response.user.name }
      return { user: user ?? undefined, cookies: sent.getSetCookie() }
    },
    createGuest: async () => {
      const { response, headers: sent } = await auth.api.signInAnonymous({ returnHeaders: true })
      return { user: { id: response.user.id, isGuest: true, name: response.user.name }, cookies: sent.getSetCookie() }
    },
    startSignIn: async (headers, provider) => {
      const { response, headers: sent } = await auth.api.signInSocial({
        headers, returnHeaders: true, body: { provider, callbackURL: RETURN_TO, errorCallbackURL: RETURN_AFTER_ERROR, disableRedirect: true },
      })
      if (!response.url) throw new Error('The sign-in did not return an address.')
      return { url: response.url, cookies: sent.getSetCookie() }
    },
    finishSignIn: (request) => auth.handler(request),
    signOut: async (headers) => {
      const { headers: sent } = await auth.api.signOut({ headers, returnHeaders: true })
      return sent.getSetCookie()
    },
  }
}
