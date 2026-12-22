import { readDocument } from '#/application/documentSchema'
import type { ProjectId } from '#/application/projects'
import type { CircuitDocument } from '#/domain/document'

export type TextStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Unsaved changes to a project, and the revision they were made to. */
export type ProjectDraft = { readonly revision: number; readonly document: CircuitDocument }

const keyFor = (name: string) => `tallcircuit:draft:${name}`
const projectKey = (id: ProjectId) => `project:${id}`

// Storage can be blocked, and its contents can be damaged. Either way there is no usable draft.

const read = (storage: TextStorage, name: string): unknown => {
  try {
    return JSON.parse(storage.getItem(keyFor(name)) ?? 'null')
  } catch {
    return undefined
  }
}

const write = (storage: TextStorage, name: string, data: unknown): boolean => {
  try {
    storage.setItem(keyFor(name), JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

export const removeDraft = (storage: TextStorage, name: string): void => {
  try {
    storage.removeItem(keyFor(name))
  } catch {
    // Nothing was stored if storage is blocked.
  }
}

export const loadDraft = (storage: TextStorage, name: string): CircuitDocument | undefined => readDocument(read(storage, name))

/** Returns false if the browser refused, for example because storage is full or blocked. */
export const saveDraft = (storage: TextStorage, name: string, document: CircuitDocument): boolean => write(storage, name, document)

export const loadProjectDraft = (storage: TextStorage, id: ProjectId): ProjectDraft | undefined => {
  const data = read(storage, projectKey(id))
  if (typeof data !== 'object' || data === null || !('revision' in data) || !('document' in data)) return undefined
  const document = readDocument(data.document)
  return document && Number.isInteger(data.revision) ? { revision: Number(data.revision), document } : undefined
}

export const saveProjectDraft = (storage: TextStorage, id: ProjectId, draft: ProjectDraft): boolean => write(storage, projectKey(id), draft)

export const removeProjectDraft = (storage: TextStorage, id: ProjectId): void => { removeDraft(storage, projectKey(id)) }
