import { and, eq, gt, sql, type SQL } from 'drizzle-orm'
import type { Refusal, UsageRepository } from '#/application/usage'
import { fail, succeed } from '#/domain/result'
import type { Database } from './projects'
import { aiRequests, newGuests } from './schema'

/** A request that has not finished after this long never will, for example because the server was restarted. */
const ABANDONED = sql`interval '3 minutes'`
const PERIOD = sql`interval '24 hours'`

/** Makes requests wait for each other while limits are checked. The number only has to be the same everywhere. */
const LOCK = sql`select pg_advisory_xact_lock(7319)`

const countIf = (condition: SQL) => sql<number>`(count(*) filter (where ${condition}))::int`

export const usageIn = (database: Database): UsageRepository => ({
  reserve: (caller, amount, limits) =>
    database.transaction(async (transaction) => {
      await transaction.execute(LOCK)
      const isTheirs = caller.userId === undefined ? sql`false` : sql`${aiRequests.userId} = ${caller.userId}`
      const [used] = await transaction
        .select({
          byUser: countIf(isTheirs),
          byAddress: countIf(sql`${aiRequests.address} = ${caller.address}`),
          running: countIf(sql`${isTheirs} and ${aiRequests.finishedAt} is null and ${aiRequests.startedAt} > now() - ${ABANDONED}`),
          spent: sql<number>`coalesce(sum(${aiRequests.cost}), 0)::int`,
        })
        .from(aiRequests)
        .where(gt(aiRequests.startedAt, sql`now() - ${PERIOD}`))
      if (!used) throw new Error('The database did not return the usage.')
      const refusals: readonly (readonly [Refusal, boolean])[] = [
        ['busy', used.running > 0],
        ['too-many', used.byUser >= (caller.isGuest ? limits.guestRequests : limits.userRequests)],
        ['address', used.byAddress >= limits.addressRequests],
        ['budget', used.spent + amount > limits.budget],
      ]
      const refusal = refusals.find(([, isReached]) => isReached)
      if (refusal) return fail(refusal[0])
      const [reserved] = await transaction
        .insert(aiRequests).values({ userId: caller.userId, address: caller.address, cost: amount }).returning({ id: aiRequests.id })
      if (!reserved) throw new Error('The database did not return the reservation.')
      return succeed(reserved.id)
    }),

  assign: async (id, userId) => { await database.update(aiRequests).set({ userId }).where(eq(aiRequests.id, id)) },

  settle: async (id, cost) => {
    if (cost === 0) await database.delete(aiRequests).where(eq(aiRequests.id, id))
    else await database.update(aiRequests).set({ cost, finishedAt: sql`now()` }).where(eq(aiRequests.id, id))
  },

  countNewGuest: (address, limits) =>
    database.transaction(async (transaction) => {
      await transaction.execute(LOCK)
      const made = await transaction.$count(newGuests, and(eq(newGuests.address, address), gt(newGuests.createdAt, sql`now() - ${PERIOD}`)))
      if (made >= limits.newGuestsPerAddress) return false
      await transaction.insert(newGuests).values({ address })
      return true
    }),
})
