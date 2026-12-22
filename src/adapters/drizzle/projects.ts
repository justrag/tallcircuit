import { and, desc, eq, sql } from 'drizzle-orm'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import { checkDocument } from '#/application/documentSchema'
import type { ChatMessage } from '#/application/chat'
import type { NewRevision, ProjectId, ProjectRepository, UserId } from '#/application/projects'
import type { CircuitDocument } from '#/domain/document'
import { fail, succeed } from '#/domain/result'
import * as schema from './schema'
import { chatMessages, projects, revisions } from './schema'

/** Any PostgreSQL connection: a real server, or PGlite in tests. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>

const ownedBy = (owner: UserId, id: ProjectId) => and(eq(projects.id, id), eq(projects.ownerId, owner))

/** Stored data is checked too. If it is damaged, that is a fault of ours and not something the user can fix. */
const stored = (row: { readonly circuit: unknown; readonly placement: unknown }): CircuitDocument => {
  const document = checkDocument(row)
  if (!document) throw new Error('A stored revision is not a valid document.')
  return document
}

/** Callers must have checked the owner, in the same transaction. */
const storeChat = async (database: Pick<Database, 'insert' | 'delete'>, projectId: ProjectId, chat: readonly ChatMessage[]) => {
  await database.delete(chatMessages).where(eq(chatMessages.projectId, projectId))
  if (chat.length > 0) await database.insert(chatMessages).values(chat.map(({ role, text }, position) => ({ projectId, position, role, text })))
}

export const projectsIn = (database: Database): ProjectRepository => ({
  list: async (owner) => {
    const rows = await database.select().from(projects).where(eq(projects.ownerId, owner)).orderBy(desc(projects.savedAt), projects.id)
    return rows.map(({ id, name, currentRevision, savedAt }) => ({ id, name, revision: currentRevision, savedAt: savedAt.toISOString() }))
  },

  create: (owner, name, { circuit, placement }, chat) =>
    database.transaction(async (transaction) => {
      const [created] = await transaction.insert(projects).values({ ownerId: owner, name, currentRevision: 1 }).returning({ id: projects.id })
      if (!created) throw new Error('The database did not return the new project.')
      await transaction.insert(revisions).values({ projectId: created.id, number: 1, circuit, placement })
      await storeChat(transaction, created.id, chat)
      return created.id
    }),

  load: async (owner, id) => {
    const [row] = await database
      .select({ name: projects.name, revision: projects.currentRevision, circuit: revisions.circuit, placement: revisions.placement })
      .from(projects)
      .innerJoin(revisions, and(eq(revisions.projectId, projects.id), eq(revisions.number, projects.currentRevision)))
      .where(ownedBy(owner, id))
    if (!row) return undefined
    const chat = await database
      .select({ role: chatMessages.role, text: chatMessages.text })
      .from(chatMessages)
      .innerJoin(projects, eq(projects.id, chatMessages.projectId))
      .where(ownedBy(owner, id))
      .orderBy(chatMessages.position)
    return { id, name: row.name, revision: row.revision, document: stored(row), chat }
  },

  save: (owner, id, { expected, document: { circuit, placement }, restoredFrom, chat }: NewRevision) =>
    database.transaction(async (transaction) => {
      // Checking and moving the current revision is one statement, so of two saves at the same moment only one succeeds.
      const [updated] = await transaction
        .update(projects)
        .set({ currentRevision: expected + 1, savedAt: sql`now()` })
        .where(and(ownedBy(owner, id), eq(projects.currentRevision, expected)))
        .returning({ id: projects.id })
      if (!updated) {
        const [existing] = await transaction.select({ id: projects.id }).from(projects).where(ownedBy(owner, id))
        return fail(existing ? 'conflict' : 'not-found')
      }
      await transaction.insert(revisions).values({ projectId: id, number: expected + 1, circuit, placement, restoredFrom })
      if (chat) await storeChat(transaction, id, chat)
      return succeed(expected + 1)
    }),

  storedBytes: async (owner) => {
    const [row] = await database
      .select({ bytes: sql<number>`coalesce(sum(pg_column_size(${revisions.circuit}) + pg_column_size(${revisions.placement})), 0)::int` })
      .from(revisions)
      .innerJoin(projects, eq(projects.id, revisions.projectId))
      .where(eq(projects.ownerId, owner))
    return row?.bytes ?? 0
  },

  rename: async (owner, id, name) =>
    (await database.update(projects).set({ name }).where(ownedBy(owner, id)).returning({ id: projects.id })).length > 0,

  remove: async (owner, id) =>
    (await database.delete(projects).where(ownedBy(owner, id)).returning({ id: projects.id })).length > 0,

  listRevisions: async (owner, id) => {
    const rows = await database
      .select({ number: revisions.number, savedAt: revisions.savedAt, restoredFrom: revisions.restoredFrom })
      .from(revisions)
      .innerJoin(projects, eq(projects.id, revisions.projectId))
      .where(ownedBy(owner, id))
      .orderBy(desc(revisions.number))
    return rows.map(({ number, savedAt, restoredFrom }) => ({
      number, savedAt: savedAt.toISOString(), ...(restoredFrom === null ? {} : { restoredFrom }),
    }))
  },

  loadRevision: async (owner, id, number) => {
    const [row] = await database
      .select({ circuit: revisions.circuit, placement: revisions.placement })
      .from(revisions)
      .innerJoin(projects, eq(projects.id, revisions.projectId))
      .where(and(ownedBy(owner, id), eq(revisions.number, number)))
    return row && stored(row)
  },
})
