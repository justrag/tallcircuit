import type { UserId } from './projects'
import type { Result } from '#/domain/result'

/** Money is counted in millionths of a dollar, so that sums stay exact. */
export type Microdollars = number

/** Per 24 hours, except where the name says otherwise. */
export type UsageLimits = {
  readonly guestRequests: number
  readonly userRequests: number
  readonly addressRequests: number
  readonly newGuestsPerAddress: number
  /** What the whole site may spend on AI. */
  readonly budget: Microdollars
}

export const USAGE_LIMITS: UsageLimits = { guestRequests: 10, userRequests: 40, addressRequests: 40, newGuestsPerAddress: 20, budget: 250_000 }

/** `address` is a keyed hash. The real address is never stored. */
export type Caller = { readonly userId: UserId | undefined; readonly isGuest: boolean; readonly address: string }

/** Why a request to the AI is refused. */
export type Refusal = 'busy' | 'too-many' | 'address' | 'budget'

export type UsageRepository = {
  /**
   * Sets aside the most a request can cost, if every limit allows it. Checking and reserving happen together,
   * so requests at the same moment cannot pass a limit together.
   */
  readonly reserve: (caller: Caller, amount: Microdollars, limits: UsageLimits) => Promise<Result<string, Refusal>>
  /** Says whose request it was, when the account was created only after the reservation. */
  readonly assign: (id: string, userId: UserId) => Promise<void>
  /** Replaces the reservation with the real cost. A request that cost nothing does not count. */
  readonly settle: (id: string, cost: Microdollars) => Promise<void>
  /** Counts a new guest account, unless this address has already made too many. */
  readonly countNewGuest: (address: string, limits: UsageLimits) => Promise<boolean>
}

type Tokens = { readonly input: number; readonly output: number }

/** Price per token, for prompts of up to 100,000 tokens. */
const PRICES: Readonly<Record<string, Tokens>> = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-sonnet-5-6': { input: 2, output: 10 },
}

export const isPriced = (model: string): boolean => model in PRICES

export const costOf = (model: string, { input, output }: Tokens): Microdollars => {
  const price = PRICES[model]
  // Without a price the budget would mean nothing. Settings are checked first, so this is a fault of ours.
  if (!price) throw new Error(`No price is known for the model ${model}.`)
  return Math.ceil(input * price.input + output * price.output)
}

export const describeRefusal = (refusal: Refusal, isGuest: boolean, limits: UsageLimits, canSignIn: boolean): string => {
  const still = 'You can still draw, change, solve and save circuits by hand, or open a recorded example from the home page.'
  switch (refusal) {
    case 'busy':
      return 'Your last request is still running. Wait a moment, then try again.'
    case 'too-many':
      return isGuest
        ? `You have used all ${limits.guestRequests} AI requests for 24 hours.${canSignIn ? ` Sign in on the Projects page to get ${limits.userRequests}.` : ''} ${still}`
        : `You have used all ${limits.userRequests} AI requests for 24 hours. ${still}`
    case 'address':
      return `Too many AI requests have come from your network in the last 24 hours. ${still}`
    case 'budget':
      return `This site has used its AI budget for now. Try again later. ${still}`
  }
}
