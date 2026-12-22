import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders, setResponseHeader } from '@tanstack/react-start/server'
import { z } from 'zod'
import type { ProviderName } from './settings'
import { services } from './setup'

/** What the browser may know about who is using it. */
export type Account = {
  /** Undefined for guests and new visitors. */
  readonly name: string | undefined
  readonly providers: readonly ProviderName[]
}

const NOBODY: Account = { name: undefined, providers: [] }

const send = (cookies: readonly string[]) => { if (cookies.length > 0) setResponseHeader('set-cookie', [...cookies]) }

export const loadAccount = createServerFn().handler(async (): Promise<Account> => {
  try {
    const accounts = services().stored?.accounts
    if (!accounts) return NOBODY
    const { user, cookies } = await accounts.identify(getRequestHeaders())
    send(cookies)
    return { name: user && !user.isGuest ? user.name : undefined, providers: accounts.providers }
  } catch (error) {
    console.error('Could not find out who is signed in', error)
    return NOBODY
  }
})

/** Returns the address of GitHub or Google to go to. Undefined if signing in is not possible now. */
export const startSignIn = createServerFn({ method: 'POST' })
  .validator(z.object({ provider: z.enum(['github', 'google']) }))
  .handler(async ({ data: { provider } }): Promise<string | undefined> => {
    try {
      const accounts = services().stored?.accounts
      if (!accounts?.providers.includes(provider)) return undefined
      const { url, cookies } = await accounts.startSignIn(getRequestHeaders(), provider)
      send(cookies)
      return url
    } catch (error) {
      console.error('Could not start signing in', error)
      return undefined
    }
  })

export const signOut = createServerFn({ method: 'POST' }).handler(async (): Promise<boolean> => {
  try {
    const accounts = services().stored?.accounts
    if (!accounts) return false
    send(await accounts.signOut(getRequestHeaders()))
    return true
  } catch (error) {
    console.error('Could not sign out', error)
    return false
  }
})
