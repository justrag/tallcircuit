/** Past, present and future states, for undo and redo. */
export type History<State> = {
  readonly past: readonly State[]
  readonly present: State
  readonly future: readonly State[]
}

const LIMIT = 200

export const startHistory = <State>(present: State): History<State> => ({ past: [], present, future: [] })

/** Moves to a new state. Doing nothing if it is the same avoids undo steps that change nothing. */
export const record = <State>(history: History<State>, next: State): History<State> =>
  next === history.present
    ? history
    : { past: [...history.past, history.present].slice(-LIMIT), present: next, future: [] }

export const undo = <State>({ past, present, future }: History<State>): History<State> => {
  const previous = past.at(-1)
  return previous === undefined
    ? { past, present, future }
    : { past: past.slice(0, -1), present: previous, future: [present, ...future] }
}

export const redo = <State>({ past, present, future }: History<State>): History<State> => {
  const [next, ...rest] = future
  return next === undefined ? { past, present, future } : { past: [...past, present], present: next, future: rest }
}
