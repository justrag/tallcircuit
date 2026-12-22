/** Backs up a database, restores it into an empty one, and checks that nothing is missing. Uses only test databases. */
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Client } from 'pg'
import { createDatabase } from '../e2e/createDatabase'
import { testDatabase } from '../e2e/testDatabase'
import { projectsIn } from '../src/adapters/drizzle/projects'
import { usageIn } from '../src/adapters/drizzle/usage'
import * as schema from '../src/adapters/drizzle/schema'
import { USAGE_LIMITS } from '../src/application/usage'
import { createAccounts } from '../src/server/auth'
import { exampleDocument } from '../src/testing/documents'

const [source, target] = [`${testDatabase}_backup`, `${testDatabase}_restored`]
const nameOf = (address: string) => new URL(address).pathname.slice(1)

const fill = async () => {
  const database = drizzle(source, { schema })
  const { user } = await createAccounts(database, { secret: randomBytes(32).toString('hex'), appUrl: 'http://localhost:3000' }).createGuest()
  const projects = projectsIn(database)
  const id = await projects.create(user.id, 'Zażółć 220 Ω', exampleDocument('bridge'), [{ role: 'user', text: 'A bridge' }])
  await projects.save(user.id, id, { expected: 1, document: exampleDocument('bypass'), chat: [{ role: 'user', text: 'Two lamps' }] })
  await usageIn(database).reserve({ userId: user.id, isGuest: true, address: 'a' }, 100, USAGE_LIMITS)
  await database.$client.end()
}

/** Every row of every table, the structure of the tables, and which migrations have run. */
const contentsOf = async (address: string) => {
  const client = new Client({ connectionString: address })
  await client.connect()
  const { rows: tables } = await client.query<{ name: string }>(
    `select format('%I.%I', schemaname, tablename) as name from pg_tables where schemaname in ('public', 'drizzle') order by 1`,
  )
  const contents: [string, number, string][] = []
  for (const { name } of tables) {
    const { rows } = await client.query<{ count: number; content: string }>(`select count(*)::int as count, coalesce(string_agg(t::text, E'\\n' order by t::text), '') as content from ${name} t`)
    if (rows[0]) contents.push([name, rows[0].count, rows[0].content])
  }
  const { rows: rules } = await client.query(`select conrelid::regclass::text as table, pg_get_constraintdef(oid) as rule from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2`)
  const { rows: indexes } = await client.query(`select indexdef from pg_indexes where schemaname = 'public' order by 1`)
  await client.end()
  return { contents, structure: JSON.stringify([rules, indexes]) }
}

await createDatabase(source)
await fill()
await createDatabase(target)
const inContainer = (command: readonly string[], input?: Buffer) =>
  execFileSync('docker', ['exec', '-i', 'tallcircuit-db', ...command], { ...(input ? { input } : {}), maxBuffer: 100_000_000 })
const backup = inContainer(['pg_dump', '--format=custom', '--no-owner', '-U', 'tallcircuit', nameOf(source)])
inContainer(['pg_restore', '--clean', '--if-exists', '--no-owner', '--exit-on-error', '--single-transaction', '-U', 'tallcircuit', '-d', nameOf(target)], backup)

const [before, after] = [await contentsOf(source), await contentsOf(target)]
const filled = before.contents.filter(([, count]) => count > 0)
if (filled.length < 7) throw new Error('The test did not fill enough tables to prove anything.')
if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('The restored database is different from the original.')
console.log(`The backup (${Math.round(backup.length / 1024)} kB) was restored. These tables are the same: ${filled.map(([name, count]) => `${name} (${count})`).join(', ')}.`)
