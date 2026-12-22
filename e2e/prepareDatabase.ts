/** Creates the test database again, empty. */
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client } from 'pg'
import { testDatabase } from './testDatabase'

const server = new URL(testDatabase)
const name = server.pathname.slice(1)
server.pathname = '/postgres'

const client = new Client({ connectionString: server.href })
await client.connect().catch((error: unknown) => {
  console.error('The browser tests need the local database. Start it with: pnpm db:start')
  throw error
})
await client.query(`drop database if exists ${name} with (force)`)
await client.query(`create database ${name}`)
await client.end()

const database = drizzle(testDatabase)
await migrate(database, { migrationsFolder: 'drizzle' })
await database.$client.end()
