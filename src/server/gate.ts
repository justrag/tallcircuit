import { mostTokens } from '#/application/chat'
import { costOf, describeRefusal, type UsageLimits, type UsageRepository } from '#/application/usage'
import type { Accounts, User, Visitor } from './auth'

export type Tokens = { readonly input: number; readonly output: number }

/** Permission for one AI request. It must be told what the request used, so the reserved money is freed. */
export type Pass = { readonly cookies: readonly string[]; readonly settle: (used: Tokens) => Promise<void> }
export type Gate = (headers: Headers) => Promise<{ readonly ok: true; readonly pass: Pass } | { readonly ok: false; readonly message: string }>

/** Creates a guest account, unless too many have come from the same place. */
export type NewGuest = (headers: Headers) => Promise<(Visitor & { readonly user: User }) | undefined>

type Parts = {
  readonly usage: UsageRepository
  readonly accounts: Accounts
  readonly limits: UsageLimits
  readonly addressOf: (headers: Headers) => string
}

export const createNewGuest = ({ usage, accounts, limits, addressOf }: Parts): NewGuest => async (headers) =>
  (await usage.countNewGuest(addressOf(headers), limits)) ? accounts.createGuest() : undefined

/** Decides whether an AI request may start. Nothing is created for a visitor who is refused. */
export const createGate = (parts: Parts & { readonly newGuest: NewGuest; readonly model: string }): Gate => async (headers) => {
  const { usage, accounts, limits, addressOf, newGuest, model } = parts
  const refuse = (message: string) => ({ ok: false, message }) as const
  const known = await accounts.identify(headers)
  const isGuest = known.user?.isGuest ?? true
  const reserved = await usage.reserve({ userId: known.user?.id, isGuest, address: addressOf(headers) }, costOf(model, mostTokens), limits)
  if (!reserved.ok) return refuse(describeRefusal(reserved.error, isGuest, limits, accounts.providers.length > 0))
  const id = reserved.value
  const settle = (used: Tokens) => usage.settle(id, costOf(model, used))
  if (known.user) return { ok: true, pass: { cookies: known.cookies, settle } }
  const guest = await newGuest(headers)
  if (!guest) {
    await settle({ input: 0, output: 0 })
    return refuse(describeRefusal('address', true, limits, false))
  }
  await usage.assign(id, guest.user.id)
  return { ok: true, pass: { cookies: guest.cookies, settle } }
}
