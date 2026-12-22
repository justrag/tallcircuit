import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client } from 'pg'
import { expect, test } from 'vitest'
import { exampleDocument } from '#/testing/documents'
import { projectsIn } from './projects'
import * as schema from './schema'

const SERVER = process.env['TEST_DATABASE_SERVER'] ?? 'postgresql://tallcircuit:tallcircuit@localhost:5433'

/** Runs one command on the test server. Returns false if there is no server. */
const administer = async (command: string) => {
  const client = new Client({ connectionString: `${SERVER}/postgres`, connectionTimeoutMillis: 2000 })
  try {
    await client.connect()
  } catch {
    return false
  }
  await client.query(command)
  await client.end()
  return true
}

const isRunning = await administer('select 1')

// PGlite has a single connection, so only a real server can show what happens when saves overlap.
test.skipIf(!isRunning)('of many saves at the same moment, exactly one succeeds', async () => {
  const name = `tallcircuit_unit_${crypto.randomUUID().replaceAll('-', '')}`
  await administer(`create database ${name}`)
  const database = drizzle({ connection: { connectionString: `${SERVER}/${name}`, max: 10 }, schema })
  try {
    await migrate(database, { migrationsFolder: 'drizzle' })
    const now = new Date()
    await database.insert(schema.user).values({ id: 'u', name: 'u', email: 'u@example.com', emailVerified: false, createdAt: now, updatedAt: now })
    const projects = projectsIn(database)
    const document = exampleDocument('bridge')
    const id = await projects.create('u', 'Bridge', document, [])
    for (const expected of [1, 2, 3]) {
      const results = await Promise.all(Array.from({ length: 10 }, () => projects.save('u', id, { expected, document, chat: [{ role: 'user', text: `save ${expected}` }] })))
      expect(results.filter(({ ok }) => ok)).toEqual([{ ok: true, value: expected + 1 }])
      expect(results.filter(({ ok }) => !ok)).toEqual(Array.from({ length: 9 }, () => ({ ok: false, error: 'conflict' })))
    }
    expect((await projects.load('u', id))?.chat).toEqual([{ role: 'user', text: 'save 3' }])
    expect((await projects.listRevisions('u', id)).map(({ number }) => number)).toEqual([4, 3, 2, 1])
  } finally {
    await database.$client.end()
    await administer(`drop database ${name}`)
  }
}, 30_000)
