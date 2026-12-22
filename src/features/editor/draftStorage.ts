import { readDocument } from '#/application/documentSchema'
import type { CircuitDocument } from '#/domain/document'

export type TextStorage = Pick<Storage, 'getItem' | 'setItem'>

const keyFor = (name: string) => `tallcircuit:draft:${name}`

export const loadDraft = (storage: TextStorage, name: string): CircuitDocument | undefined => {
  try {
    const text = storage.getItem(keyFor(name))
    return text === null ? undefined : readDocument(JSON.parse(text))
  } catch {
    // Storage can be blocked, and its contents can be damaged. Either way there is no usable draft.
    return undefined
  }
}

/** Returns false if the browser refused, for example because storage is full or blocked. */
export const saveDraft = (storage: TextStorage, name: string, document: CircuitDocument): boolean => {
  try {
    storage.setItem(keyFor(name), JSON.stringify(document))
    return true
  } catch {
    return false
  }
}
