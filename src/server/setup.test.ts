import { describe, expect, test } from 'vitest'
import { USAGE_LIMITS } from '#/application/usage'
import { readSettings, type Environment } from './settings'
import { servicesFrom } from './setup'

const secret = 's'.repeat(32)
const DATABASE_URL = 'postgresql://localhost/x'
const good: Environment = { APP_URL: 'https://example.com', BEHIND_PROXY: 'true', DATABASE_URL, BETTER_AUTH_SECRET: secret }
const mistakesIn = (environment: Environment) => {
  const settings = readSettings(environment)
  return settings.ok ? [] : settings.error
}

test('without settings, saving and AI are off and everything else works', () => {
  expect(servicesFrom({}, false)).toEqual({ model: undefined, stored: undefined })
})

test('AI without a database, and so without limits, works only in development', () => {
  const environment = { ANTHROPIC_API_KEY: 'k' }
  expect(servicesFrom(environment, true).model).toBeDefined()
  expect(servicesFrom(environment, false).model).toBeUndefined()
})

describe('settings', () => {
  test('a complete set is accepted, with the limits from the specification', () => {
    expect(readSettings(good)).toMatchObject({ ok: true, value: { limits: USAGE_LIMITS, providers: {}, isBehindProxy: true } })
    expect(readSettings({ ...good, AI_DAILY_BUDGET_DOLLARS: '0.1', AI_GUEST_REQUESTS: '0' })).toMatchObject({ value: { limits: { budget: 100_000, guestRequests: 0 } } })
  })

  test.each<[string, Environment]>([
    ['BETTER_AUTH_SECRET', { ...good, BETTER_AUTH_SECRET: undefined }],
    ['BETTER_AUTH_SECRET', { ...good, BETTER_AUTH_SECRET: 'short' }],
    ['BEHIND_PROXY', { ...good, BEHIND_PROXY: undefined }],
    ['BEHIND_PROXY', { ...good, APP_URL: 'http://203.0.113.7.sslip.io', BEHIND_PROXY: 'false' }],
    ['APP_URL', { ...good, APP_URL: 'https://example.com/' }],
    ['APP_URL', { ...good, APP_URL: 'example' }],
    ['AI_MODEL', { ...good, AI_MODEL: 'claude-unknown' }],
    ['limits', { ...good, AI_DAILY_BUDGET_DOLLARS: 'lots' }],
    ['limits', { ...good, AI_USER_REQUESTS: '-1' }],
    ['GITHUB_CLIENT_SECRET', { ...good, GITHUB_CLIENT_ID: 'x' }],
    ['GOOGLE_CLIENT_ID', { ...good, GOOGLE_CLIENT_SECRET: 'x' }],
  ])('a mistake in %s is reported', (name, environment) => {
    expect(mistakesIn(environment)).toEqual([expect.stringContaining(name)])
  })

  test('all mistakes are reported together, without their values', () => {
    const mistakes = mistakesIn({ ...good, BETTER_AUTH_SECRET: 'my-secret', AI_MODEL: 'my-model' })
    expect(mistakes).toHaveLength(2)
    expect(mistakes.join()).not.toMatch(/my-secret|my-model/)
  })
})
