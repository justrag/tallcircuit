import { betterAuth } from 'better-auth/minimal'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { anonymous } from 'better-auth/plugins'
import type { Database } from '#/adapters/drizzle/projects'
import * as schema from '#/adapters/drizzle/schema'
import type { UserId } from '#/application/projects'

const DAY = 24 * 60 * 60

type Settings = { readonly secret: string; readonly appUrl: string }

/** Who is asking, and any cookies the browser must be sent. */
export type Visitor = { readonly userId: UserId | undefined; readonly cookies: readonly string[] }

/** Works out who sent a request, and creates guest accounts. */
export type Accounts = {
  readonly identify: (headers: Headers) => Promise<Visitor>
  readonly createGuest: () => Promise<Visitor & { readonly userId: UserId }>
}

export const createAccounts = (database: Database, { secret, appUrl }: Settings): Accounts => {
  const auth = betterAuth({
    database: drizzleAdapter(database, { provider: 'pg', schema }),
    secret,
    baseURL: appUrl,
    session: { expiresIn: 30 * DAY, updateAge: DAY },
    advanced: {
      useSecureCookies: appUrl.startsWith('https://'),
      // Addresses are personal data and nothing here needs them.
      ipAddress: { disableIpTracking: true },
    },
    plugins: [anonymous()],
    telemetry: { enabled: false },
  })
  return {
    identify: async (headers) => {
      const { response, headers: sent } = await auth.api.getSession({ headers, returnHeaders: true })
      return { userId: response?.user.id, cookies: sent.getSetCookie() }
    },
    createGuest: async () => {
      const { response, headers: sent } = await auth.api.signInAnonymous({ returnHeaders: true })
      return { userId: response.user.id, cookies: sent.getSetCookie() }
    },
  }
}
