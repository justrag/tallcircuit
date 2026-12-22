import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import * as schema from '#/adapters/drizzle/schema'

/** A new, empty database in memory, with our tables. */
export const testDatabase = async () => {
  const database = drizzle({ client: new PGlite(), schema })
  await migrate(database, { migrationsFolder: 'drizzle' })
  return database
}
