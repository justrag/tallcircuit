/** Starts the Docker image `tallcircuit:test` with an empty database and checks that the whole app works in it. */
import { execFileSync, spawnSync } from 'node:child_process'
import { chromium, expect } from '@playwright/test'
import { Client } from 'pg'
import { testDatabase } from '../e2e/testDatabase'

const NAME = 'tallcircuit-image-test'
const ADDRESS = 'http://localhost:3419'
const database = `${testDatabase}_image`
const docker = (...args: readonly string[]) => execFileSync('docker', args, { encoding: 'utf8' })

const run = (settings: Readonly<Record<string, string>>) => docker(
  'run', '--detach', '--name', NAME, '--network', 'host', '--read-only', '--cap-drop', 'ALL', '--memory', '512m',
  ...Object.entries({ PORT: '3419', APP_URL: ADDRESS, BETTER_AUTH_SECRET: 'only-for-tests-only-for-tests-only', ...settings }).flatMap(([name, value]) => ['--env', `${name}=${value}`]),
  'tallcircuit:test',
)
const remove = () => spawnSync('docker', ['rm', '--force', NAME])
const isHealthy = () => fetch(`${ADDRESS}/api/health`).then(({ ok }) => ok, () => false)

const server = new URL(database)
server.pathname = '/postgres'
const client = new Client({ connectionString: server.href })
await client.connect()
await client.query('drop database if exists tallcircuit_test_image with (force)')
await client.query('create database tallcircuit_test_image')
await client.end()

remove()
const browser = await chromium.launch()
try {
  // A mistake in the settings must stop the start, and must not print the value.
  run({ DATABASE_URL: database, BETTER_AUTH_SECRET: 'too-short' })
  expect(Number(docker('wait', NAME))).toBe(1)
  const { stderr } = spawnSync('docker', ['logs', NAME], { encoding: 'utf8' })
  expect(stderr).toContain('BETTER_AUTH_SECRET')
  expect(stderr).not.toContain('too-short')
  remove()

  run({ DATABASE_URL: database })
  await expect.poll(isHealthy, { timeout: 30_000 }).toBe(true)

  const page = await browser.newPage()
  const problems: string[] = []
  page.on('pageerror', ({ message }) => problems.push(message))
  await page.goto(ADDRESS)
  await page.getByRole('link', { name: 'Draw a circuit, then change it' }).click()
  await expect(page.locator('.part')).toHaveCount(4, { timeout: 15_000 })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page).toHaveURL(/\/projects\/.+/)
  const id = new URL(page.url()).pathname

  // Projects outlive the container, as they must when a new version starts.
  docker('stop', '--time', '30', NAME)
  expect(docker('inspect', '--format', '{{.State.ExitCode}}', NAME).trim()).toBe('0')
  remove()
  run({ DATABASE_URL: database })
  await expect.poll(isHealthy, { timeout: 30_000 }).toBe(true)
  await page.goto(`${ADDRESS}${id}`)
  await expect(page.locator('.part')).toHaveCount(4)

  const home = await fetch(ADDRESS)
  expect(home.headers.get('x-frame-options')).toBe('DENY')
  const asset = /\/assets\/[^"]+\.js/.exec(await home.text())?.[0] ?? ''
  expect((await fetch(`${ADDRESS}${asset}`)).headers.get('cache-control')).toContain('immutable')
  expect((await fetch(`${ADDRESS}/api/auth/sign-in/anonymous`, { method: 'POST' })).status).toBe(404)
  expect(problems).toEqual([])
  expect(docker('exec', NAME, 'whoami').trim()).toBe('node')
  console.log(`The image works. Its size is ${Math.round(Number(docker('image', 'inspect', '--format', '{{.Size}}', 'tallcircuit:test')) / 1_000_000)} MB.`)
} catch (error) {
  console.error(spawnSync('docker', ['logs', '--tail', '40', NAME], { encoding: 'utf8' }))
  throw error
} finally {
  await browser.close()
  remove()
}
