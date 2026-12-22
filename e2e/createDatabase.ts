import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client } from 'pg'

/** Creates the database at this address again, empty but with our tables. Never use it for a database with real projects. */
export const createDatabase = async (address: string) => {
  const server = new URL(address)
  const name = server.pathname.slice(1)
  if (!/^tallcircuit_test[a-z_]*$/.test(name)) throw new Error(`${name} is not a test database.`)
  server.pathname = '/postgres'
  const client = new Client({ connectionString: server.href })
  await client.connect().catch((error: unknown) => {
    console.error('These tests need the local database. Start it with: pnpm db:start')
    throw error
  })
  await client.query(`drop database if exists ${name} with (force)`)
  await client.query(`create database ${name}`)
  await client.end()

  const database = drizzle(address)
  await migrate(database, { migrationsFolder: 'drizzle' })
  await database.$client.end()
}
