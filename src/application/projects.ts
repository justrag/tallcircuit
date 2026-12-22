import { z } from 'zod'
import type { CircuitDocument } from '#/domain/document'
import { fail, succeed, type Result } from '#/domain/result'
import { LIMITS } from '#/domain/validate'
import { chatMessage, type ChatMessage } from './chat'
import { checkDocument } from './documentSchema'

export const PROJECT_LIMITS = { nameLength: 80, projects: 100, revisions: 500, documentBytes: 500_000, chatMessages: 200, storedBytes: 20_000_000 } as const

export type UserId = string
export type ProjectId = string

/** Times are ISO 8601 text, because they travel from the server to the browser. */
export type ProjectSummary = { readonly id: ProjectId; readonly name: string; readonly revision: number; readonly savedAt: string }
export type Project = { readonly id: ProjectId; readonly name: string; readonly revision: number; readonly document: CircuitDocument; readonly chat: readonly ChatMessage[] }
export type RevisionSummary = { readonly number: number; readonly savedAt: string; readonly restoredFrom?: number }

/** A project that belongs to someone else is reported as not found, so nobody can learn that it exists. */
export type ProjectError = 'not-found' | 'conflict' | 'too-many' | 'invalid' | 'unavailable' | 'too-many-guests'
export type Outcome<Value> = Result<Value, ProjectError>

export type NewRevision = {
  readonly expected: number
  readonly document: CircuitDocument
  readonly restoredFrom?: number
  /** The whole conversation, which replaces the stored one. Without it, the stored one stays. */
  readonly chat?: readonly ChatMessage[] | undefined
}

/** Where projects are kept. Every operation takes the owner and must touch only that owner's projects. */
export type ProjectRepository = {
  readonly list: (owner: UserId) => Promise<readonly ProjectSummary[]>
  readonly create: (owner: UserId, name: string, document: CircuitDocument, chat: readonly ChatMessage[]) => Promise<ProjectId>
  readonly load: (owner: UserId, id: ProjectId) => Promise<Project | undefined>
  /** Adds a revision only if `expected` is still the current one. Returns the new number. */
  readonly save: (owner: UserId, id: ProjectId, revision: NewRevision) => Promise<Result<number, 'not-found' | 'conflict'>>
  /** How much space all revisions of an owner take. */
  readonly storedBytes: (owner: UserId) => Promise<number>
  readonly rename: (owner: UserId, id: ProjectId, name: string) => Promise<boolean>
  readonly remove: (owner: UserId, id: ProjectId) => Promise<boolean>
  readonly listRevisions: (owner: UserId, id: ProjectId) => Promise<readonly RevisionSummary[]>
  readonly loadRevision: (owner: UserId, id: ProjectId, number: number) => Promise<CircuitDocument | undefined>
}

const projectName = z.string().trim().min(1).max(PROJECT_LIMITS.nameLength).regex(/^\P{C}+$/u)

export const readProjectName = (text: string): Result<string, string> => {
  const { success, data } = projectName.safeParse(text)
  return success ? succeed(data) : fail(`Enter a name of 1 to ${PROJECT_LIMITS.nameLength} characters.`)
}

/** The newest part of a conversation that can be saved with a project. */
export const chatToSave = (chat: readonly ChatMessage[]): ChatMessage[] => chat.slice(-PROJECT_LIMITS.chatMessages)

/** PostgreSQL cannot store the character U+0000. */
const storedMessage = chatMessage.refine(({ text }) => !text.includes('\u0000'))
const chat = z.array(storedMessage).max(PROJECT_LIMITS.chatMessages).optional()
const id = z.uuid()
const revision = z.int().positive()

/** What each operation accepts from the browser. The document is checked separately, by the use case. */
export const projectInput = {
  id: z.object({ id }),
  create: z.object({ name: projectName, document: z.unknown(), chat }),
  save: z.object({ id, expected: revision, document: z.unknown(), chat }),
  rename: z.object({ id, name: projectName }),
  revision: z.object({ id, number: revision }),
  restore: z.object({ id, number: revision, expected: revision }),
}

const documentToSave = (data: unknown): CircuitDocument | undefined => {
  if (JSON.stringify(data ?? null).length > PROJECT_LIMITS.documentBytes) return undefined
  const document = checkDocument(data)
  return document && document.circuit.components.length <= LIMITS.parts ? document : undefined
}

const found = <Value>(value: Value | undefined): Outcome<Value> => (value === undefined ? fail('not-found') : succeed(value))

const isFull = async (projects: ProjectRepository, owner: UserId) => (await projects.storedBytes(owner)) >= PROJECT_LIMITS.storedBytes

export const createProject = async (
  projects: ProjectRepository, owner: UserId, input: { readonly name: string; readonly document: unknown; readonly chat?: readonly ChatMessage[] | undefined },
): Promise<Outcome<ProjectId>> => {
  const document = documentToSave(input.document)
  if (!document) return fail('invalid')
  if ((await projects.list(owner)).length >= PROJECT_LIMITS.projects || (await isFull(projects, owner))) return fail('too-many')
  return succeed(await projects.create(owner, input.name, document, input.chat ?? []))
}

export const loadProject = async (projects: ProjectRepository, owner: UserId, project: ProjectId): Promise<Outcome<Project>> =>
  found(await projects.load(owner, project))

export const saveProject = async (
  projects: ProjectRepository, owner: UserId,
  input: { readonly id: ProjectId; readonly expected: number; readonly document: unknown; readonly chat?: readonly ChatMessage[] | undefined },
): Promise<Outcome<number>> => {
  const document = documentToSave(input.document)
  if (!document) return fail('invalid')
  if (input.expected >= PROJECT_LIMITS.revisions || (await isFull(projects, owner))) return fail('too-many')
  return projects.save(owner, input.id, { expected: input.expected, document, chat: input.chat })
}

export const loadRevision = async (
  projects: ProjectRepository, owner: UserId, project: ProjectId, number: number,
): Promise<Outcome<CircuitDocument>> => found(await projects.loadRevision(owner, project, number))

/** Copies an old revision into a new one, so nothing in the history is lost. */
export const restoreRevision = async (
  projects: ProjectRepository, owner: UserId,
  input: { readonly id: ProjectId; readonly number: number; readonly expected: number },
): Promise<Outcome<number>> => {
  if (input.expected >= PROJECT_LIMITS.revisions || (await isFull(projects, owner))) return fail('too-many')
  const document = await projects.loadRevision(owner, input.id, input.number)
  return document
    ? projects.save(owner, input.id, { expected: input.expected, document, restoredFrom: input.number })
    : fail('not-found')
}
