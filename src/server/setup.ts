import { drizzle } from 'drizzle-orm/node-postgres'
import { projectsIn } from '#/adapters/drizzle/projects'
import * as schema from '#/adapters/drizzle/schema'
import { createAccounts } from './auth'
import { createProjectService, type ProjectService } from './projectService'

type Environment = Readonly<Record<string, string | undefined>>

/** Connects saving to the database. Undefined if no database is set up, which turns saving off. */
export const projectServiceFrom = (environment: Environment): ProjectService | undefined => {
  const databaseUrl = environment['DATABASE_URL']
  if (!databaseUrl) return undefined
  const secret = environment['BETTER_AUTH_SECRET']
  if (!secret || secret.length < 32) throw new Error('DATABASE_URL is set, so BETTER_AUTH_SECRET must be too, with at least 32 characters.')
  const database = drizzle({ connection: { connectionString: databaseUrl, connectionTimeoutMillis: 5000 }, schema })
  // Without a listener, an idle connection that breaks would stop the whole server.
  database.$client.on('error', (error) => { console.error('Lost a database connection', error) })
  return createProjectService({
    projects: projectsIn(database),
    accounts: createAccounts(database, { secret, appUrl: environment['APP_URL'] ?? 'http://localhost:3000' }),
  })
}
