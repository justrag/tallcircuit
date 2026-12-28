import { createStore, type StoreApi } from 'zustand/vanilla'
import type { Circuit, ComponentId, PartKind, Terminal } from '#/domain/circuit'
import type { CircuitDocument } from '#/domain/document'
import type { ChatMessage } from '#/application/chat'
import * as edit from '#/domain/edit'
import { dropParts } from '#/domain/insert'
import type { Point } from '#/domain/geometry'
import { record, redo, startHistory, undo, type History } from '#/domain/history'
import { startReview, toggleDecision, type Review } from '#/domain/review'
import { solve, type Solution } from '#/domain/solve'
import type { Problem } from '#/domain/problems'
import type { Result } from '#/domain/result'

export type Selection = { readonly parts: readonly ComponentId[]; readonly wires: readonly Terminal[] }

type Answer = { readonly circuit: Circuit; readonly result: Result<Solution, readonly Problem[]> }

export type EditorState = {
  readonly history: History<CircuitDocument>
  readonly selection: Selection
  /** The last answer, and the circuit it belongs to. */
  readonly answer: Answer | undefined
  /** Changes suggested by the AI, while the user is deciding about them. */
  readonly review: Review | undefined
  /** The conversation with the AI. It is saved with the project. */
  readonly chat: readonly ChatMessage[]
  /** Changes whenever the view should be fitted to the circuit again. */
  readonly fitRequest: number
}

export type EditorActions = {
  readonly add: (kind: PartKind['kind'], near: Point) => void
  readonly move: (moves: ReadonlyMap<ComponentId, Point>) => void
  readonly connect: (from: Terminal, to: Terminal) => void
  readonly disconnect: (from: Terminal) => void
  readonly setValue: (id: ComponentId, value: PartKind) => void
  readonly rename: (id: ComponentId, name: string) => void
  readonly toggleSwitch: (id: ComponentId) => void
  readonly select: (selection: Selection) => void
  readonly rotateSelection: () => void
  readonly deleteSelection: () => void
  readonly replace: (document: CircuitDocument) => void
  /** Opens a review. The circuit must use the IDs of the present one. */
  readonly propose: (circuit: Circuit) => void
  readonly toggleDecision: (index: number) => void
  readonly acceptReview: () => void
  readonly cancelReview: () => void
  readonly setChat: (chat: readonly ChatMessage[]) => void
  readonly undo: () => void
  readonly redo: () => void
  readonly solve: () => void
}

export type EditorStore = StoreApi<EditorState & { readonly actions: EditorActions }>

const NOTHING: Selection = { parts: [], wires: [] }

export const answerFor = (circuit: Circuit): Answer => ({ circuit, result: solve(circuit) })

/** Results count as current only for exactly the circuit they were calculated from. */
export const isAnswerCurrent = ({ answer, history }: EditorState): boolean =>
  answer !== undefined && answer.circuit === history.present.circuit

export const currentSolution = (state: EditorState): Solution | undefined =>
  isAnswerCurrent(state) && state.answer?.result.ok ? state.answer.result.value : undefined

const sameItems = <Item>(p: readonly Item[], q: readonly Item[]) =>
  p.length === q.length && p.every((item, index) => item === q[index])

export const createEditorStore = (document: CircuitDocument, chat: readonly ChatMessage[] = []): EditorStore =>
  createStore((set, get) => {
    const change = (update: (document: CircuitDocument) => CircuitDocument) => {
      set(({ history }) => ({ history: record(history, update(history.present)) }))
    }
    /** Undo and redo can bring back or remove parts, so an old selection may no longer exist. */
    const travel = (step: typeof undo) => {
      set(({ history }) => ({ history: step(history), selection: NOTHING }))
    }
    return {
      history: startHistory(document),
      selection: NOTHING,
      answer: undefined,
      review: undefined,
      chat,
      fitRequest: 0,
      actions: {
        add: (kind, near) => {
          const added = edit.addPart(get().history.present, kind, near)
          change(() => added.document)
          set({ selection: { parts: [added.id], wires: [] } })
        },
        move: (moves) => {
          change((present) => dropParts(present, moves))
        },
        connect: (from, to) => {
          change((present) => edit.connect(present, from, to))
        },
        disconnect: (from) => {
          change((present) => edit.disconnect(present, from))
        },
        setValue: (id, value) => {
          change((present) => edit.setValue(present, id, value))
        },
        rename: (id, name) => {
          change((present) => edit.renamePart(present, id, name))
        },
        toggleSwitch: (id) => {
          const wasSolved = currentSolution(get()) !== undefined
          const part = get().history.present.circuit.components.find((component) => component.id === id)
          if (part?.kind !== 'switch') return
          change((present) => edit.setValue(present, id, { kind: 'switch', closed: !part.closed }))
          if (wasSolved) set({ answer: answerFor(get().history.present.circuit) })
        },
        select: (selection) => {
          const { parts, wires } = get().selection
          if (!sameItems(parts, selection.parts) || !sameItems(wires, selection.wires)) set({ selection })
        },
        rotateSelection: () => {
          const { parts } = get().selection
          if (parts.length > 0) change((present) => edit.rotateParts(present, parts))
        },
        deleteSelection: () => {
          const { parts, wires } = get().selection
          if (parts.length + wires.length === 0) return
          change((present) => {
            const cut = wires
              .filter(({ componentId }) => !parts.includes(componentId))
              .reduce(edit.disconnect, present)
            return parts.length > 0 ? edit.removeParts(cut, parts) : cut
          })
          set({ selection: NOTHING })
        },
        replace: (next) => {
          change(() => next)
          set(({ fitRequest }) => ({ selection: NOTHING, fitRequest: fitRequest + 1 }))
        },
        propose: (circuit) => {
          set(({ history, fitRequest }) => ({ review: startReview(history.present, circuit), selection: NOTHING, fitRequest: fitRequest + 1 }))
        },
        toggleDecision: (index) => {
          set(({ review }) => ({ review: review && toggleDecision(review, index) }))
        },
        acceptReview: () => {
          const { review } = get()
          if (review) change(() => review.preview)
          set({ review: undefined })
        },
        cancelReview: () => {
          set({ review: undefined })
        },
        setChat: (next) => {
          set({ chat: next })
        },
        undo: () => {
          travel(undo)
        },
        redo: () => {
          travel(redo)
        },
        solve: () => {
          set({ answer: answerFor(get().history.present.circuit) })
        },
      },
    }
  })
