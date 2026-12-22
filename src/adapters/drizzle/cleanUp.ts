import { and, eq, isNotNull, lt, notExists, sql } from 'drizzle-orm'
import type { Database } from './projects'
import { aiRequests, newGuests, session, user, verification } from './schema'

const before = (age: string) => sql`now() - ${age}::interval`

/**
 * Deletes what is no longer needed. A guest is deleted with all their projects once their session has ended,
 * 30 days after their last visit, because from then on nobody can open those projects.
 */
export const cleanUp = async (database: Database): Promise<{ readonly guests: number }> => {
  await database.delete(session).where(lt(session.expiresAt, sql`now()`))
  const guests = await database
    .delete(user)
    .where(and(
      eq(user.isAnonymous, true),
      // Leaves out a guest whose first session is being written at this moment.
      lt(user.createdAt, before('1 day')),
      notExists(database.select({ id: session.id }).from(session).where(eq(session.userId, user.id))),
    ))
    .returning({ id: user.id })
  await database.delete(verification).where(lt(verification.expiresAt, sql`now()`))
  await database.delete(newGuests).where(lt(newGuests.createdAt, before('7 days')))
  await database.update(aiRequests).set({ address: null }).where(and(isNotNull(aiRequests.address), lt(aiRequests.startedAt, before('7 days'))))
  await database.delete(aiRequests).where(lt(aiRequests.startedAt, before('90 days')))
  return { guests: guests.length }
}
