import { isPriced, USAGE_LIMITS, type UsageLimits } from '#/application/usage'
import { fail, succeed, type Result } from '#/domain/result'

export type Environment = Readonly<Record<string, string | undefined>>
export type ProviderName = 'github' | 'google'
export type Providers = Readonly<Partial<Record<ProviderName, { readonly clientId: string; readonly clientSecret: string }>>>

export type Settings = {
  readonly appUrl: string
  /** Undefined turns off saving, accounts and, outside development, live AI. */
  readonly database: { readonly url: string; readonly secret: string } | undefined
  readonly ai: { readonly apiKey: string; readonly model: string } | undefined
  readonly providers: Providers
  readonly limits: UsageLimits
  /** True if a reverse proxy in front of the app says where requests come from. */
  readonly isBehindProxy: boolean
}

const DEFAULT_MODEL = 'claude-haiku-5-5'

/** Reads every setting at once and lists all mistakes, without repeating any value: it could be a secret. */
export const readSettings = (environment: Environment): Result<Settings, readonly string[]> => {
  const read = (name: string) => environment[name]?.trim() || undefined
  const appUrl = read('APP_URL') ?? 'http://localhost:3000'
  const databaseUrl = read('DATABASE_URL')
  const secret = read('BETTER_AUTH_SECRET') ?? ''
  const model = read('AI_MODEL') ?? DEFAULT_MODEL
  const isPublic = URL.canParse(appUrl) && !['localhost', '127.0.0.1'].includes(new URL(appUrl).hostname)
  const isBehindProxy = read('BEHIND_PROXY') === 'true'

  const limit = (name: string, usual: number, scale = 1) => {
    const text = read(name)
    return text === undefined ? usual : Math.round(Number(text) * scale)
  }
  const limits: UsageLimits = {
    ...USAGE_LIMITS,
    guestRequests: limit('AI_GUEST_REQUESTS', USAGE_LIMITS.guestRequests),
    userRequests: limit('AI_USER_REQUESTS', USAGE_LIMITS.userRequests),
    addressRequests: limit('AI_ADDRESS_REQUESTS', USAGE_LIMITS.addressRequests),
    newGuestsPerAddress: limit('NEW_GUESTS_PER_ADDRESS', USAGE_LIMITS.newGuestsPerAddress),
    budget: limit('AI_DAILY_BUDGET_DOLLARS', USAGE_LIMITS.budget, 1_000_000),
  }
  const provider = (name: string) => {
    const [clientId, clientSecret] = [read(`${name}_CLIENT_ID`), read(`${name}_CLIENT_SECRET`)]
    return { isHalfSet: (clientId === undefined) !== (clientSecret === undefined), keys: clientId && clientSecret ? { clientId, clientSecret } : undefined }
  }
  const [github, google] = [provider('GITHUB'), provider('GOOGLE')]

  const mistakes = [
    ...(URL.canParse(appUrl) && new URL(appUrl).origin === appUrl ? [] : ['APP_URL must be an address without a path or a final slash, such as https://example.com.']),
    ...(databaseUrl && secret.length < 32 ? ['DATABASE_URL is set, so BETTER_AUTH_SECRET must be too, with at least 32 characters.'] : []),
    ...(isPriced(model) ? [] : ['AI_MODEL is a model whose price is not known, so spending could not be limited.']),
    ...(Object.values(limits).every((value) => Number.isFinite(value) && value >= 0) ? [] : ['The AI limits must be numbers that are not negative.']),
    ...(github.isHalfSet ? ['Set both GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET, or neither.'] : []),
    ...(google.isHalfSet ? ['Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither.'] : []),
    ...(isPublic && !isBehindProxy ? ['APP_URL is public, so BEHIND_PROXY must be true. Otherwise all visitors would share one limit.'] : []),
  ]
  if (mistakes.length > 0) return fail(mistakes)
  const apiKey = read('ANTHROPIC_API_KEY')
  return succeed({
    appUrl, limits, isBehindProxy,
    database: databaseUrl ? { url: databaseUrl, secret } : undefined,
    ai: apiKey ? { apiKey, model } : undefined,
    providers: { ...(github.keys ? { github: github.keys } : {}), ...(google.keys ? { google: google.keys } : {}) },
  })
}
