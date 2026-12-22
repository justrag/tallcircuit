import type { LanguageModel } from 'ai'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import { cleanUp } from '#/adapters/drizzle/cleanUp'
import { projectsIn } from '#/adapters/drizzle/projects'
import * as schema from '#/adapters/drizzle/schema'
import { usageIn } from '#/adapters/drizzle/usage'
import { addressCode } from './address'
import { createAccounts, type Accounts } from './auth'
import { createGate, createNewGuest, type Gate } from './gate'
import { modelFrom } from './model'
import { createProjectService, type ProjectService } from './projectService'
import { readSettings, type Environment } from './settings'

export type Services = {
  /** Undefined turns live AI off. */
  readonly model: LanguageModel | undefined
  /** These need the database. Without one, circuits can still be drawn and solved. */
  readonly stored: { readonly projects: ProjectService; readonly accounts: Accounts; readonly gate: Gate; readonly isReachable: () => Promise<boolean> } | undefined
}

const HOUR = 60 * 60 * 1000

/** Connects everything the server needs. `isDevelopment` allows AI without limits when there is no database. */
export const servicesFrom = (environment: Environment, isDevelopment: boolean): Services => {
  const settings = readSettings(environment)
  if (!settings.ok) throw new Error(`The settings are not right:\n${settings.error.join('\n')}`)
  const { database: connection, ai, appUrl, providers, limits, isBehindProxy } = settings.value
  if (!connection) return { model: isDevelopment ? modelFrom(ai) : undefined, stored: undefined }

  const database = drizzle({ connection: { connectionString: connection.url, connectionTimeoutMillis: 5000 }, schema })
  // Without a listener, an idle connection that breaks would stop the whole server.
  database.$client.on('error', (error) => { console.error('Lost a database connection', error) })
  const accounts = createAccounts(database, { secret: connection.secret, appUrl, providers })
  const parts = { usage: usageIn(database), accounts, limits, addressOf: (headers: Headers) => addressCode(headers, isBehindProxy, connection.secret) }
  const newGuest = createNewGuest(parts)

  const tidy = () => {
    cleanUp(database).then(
      ({ guests }) => { if (guests > 0) console.log(`Deleted ${guests} guests who had not been back for 30 days.`) },
      (error: unknown) => { console.error('Cleaning up failed', error) },
    )
  }
  // On a developer's computer, projects stay until the developer deletes them.
  if (!isDevelopment) {
    tidy()
    setInterval(tidy, 6 * HOUR).unref()
  }
  return {
    model: modelFrom(ai),
    stored: {
      accounts,
      projects: createProjectService({ projects: projectsIn(database), accounts, newGuest }),
      gate: createGate({ ...parts, newGuest, model: ai?.model ?? '' }),
      isReachable: () => database.execute(sql`select 1`).then(() => true, () => false),
    },
  }
}

let shared: Services | undefined

/** Connects on first use, and only once. */
export const services = (): Services => (shared ??= servicesFrom(process.env, import.meta.env.DEV))
