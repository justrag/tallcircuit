import type { ChatMessage } from '#/application/chat'
import type { ProjectId } from '#/application/projects'
import type { CircuitDocument } from '#/domain/document'
import type { ProjectDraft } from '../editor/draftStorage'
import { createEditorStore, type EditorStore } from '../editor/store'

/** An open project: its editor, and the saved revision its changes are based on. */
export type Session = {
  readonly store: EditorStore
  readonly revision: number
  /** The document as saved. Undefined after a reload with unsaved changes, because only the changed version was kept. */
  readonly saved: CircuitDocument | undefined
}

type Loaded = { readonly revision: number; readonly document: CircuitDocument; readonly chat: readonly ChatMessage[] }

export const isSaved = ({ store, saved }: Session): boolean => store.getState().history.present === saved

/** Chooses what to show when a project opens: the open editor, the unsaved changes, or the saved version. */
export const openSession = (loaded: Loaded, open: Session | undefined, draft: ProjectDraft | undefined): Session => {
  // Without unsaved changes, a newer revision from another tab simply replaces what was open.
  if (open && (open.revision >= loaded.revision || !isSaved(open))) return open
  if (draft) return { store: createEditorStore(draft.document, loaded.chat), revision: draft.revision, saved: undefined }
  return { store: createEditorStore(loaded.document, loaded.chat), revision: loaded.revision, saved: loaded.document }
}

// Kept while the page is open, so the first save of a new circuit does not lose its undo history.
const sessions = new Map<ProjectId, Session>()

export const sessionOf = (id: ProjectId): Session | undefined => sessions.get(id)
export const keepSession = (id: ProjectId, session: Session): void => { sessions.set(id, session) }
export const endSession = (id: ProjectId): void => { sessions.delete(id) }
