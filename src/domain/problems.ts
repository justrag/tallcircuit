/** Reasons a circuit cannot be solved. Parts are given by name, ready to show. */
export type Problem =
  | { readonly kind: 'too-many-parts'; readonly limit: number }
  | { readonly kind: 'invalid-name'; readonly part: string }
  | { readonly kind: 'duplicate-part'; readonly part: string }
  | { readonly kind: 'unknown-net'; readonly part: string }
  | { readonly kind: 'value-out-of-range'; readonly part: string }
  | { readonly kind: 'short-circuit'; readonly parts: readonly string[] }
  | { readonly kind: 'conflicting-batteries'; readonly parts: readonly string[] }
  | { readonly kind: 'undetermined-current'; readonly parts: readonly string[] }
  | { readonly kind: 'internal' }

/** Things worth telling the user about a circuit that was solved. */
export type Notice =
  | { readonly kind: 'no-battery' }
  | { readonly kind: 'loose-end'; readonly part: string }

const list = (names: readonly string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`

export const describeProblem = (problem: Problem): string => {
  switch (problem.kind) {
    case 'too-many-parts':
      return `A circuit can have at most ${problem.limit} parts.`
    case 'invalid-name':
      return `The part name "${problem.part}" is empty, too long or contains characters that cannot be used.`
    case 'duplicate-part':
      return `More than one part is called ${problem.part}.`
    case 'unknown-net':
      return `${problem.part} is connected to something that does not exist.`
    case 'value-out-of-range':
      return `The value of ${problem.part} is outside the supported range.`
    case 'short-circuit':
      return problem.parts.length === 1
        ? `The two sides of ${list(problem.parts)} are joined directly, which is a short circuit.`
        : `${list(problem.parts)} form a short circuit, with nothing to limit the current.`
    case 'conflicting-batteries':
      return `${list(problem.parts)} force different voltages between the same two points.`
    case 'undetermined-current':
      return `${list(problem.parts)} form a loop with no resistance, so the current in each one cannot be determined.`
    case 'internal':
      return 'The calculation did not pass its own checks. This is a fault in the app, not in your circuit.'
  }
}

export const describeNotice = (notice: Notice): string => {
  switch (notice.kind) {
    case 'no-battery':
      return 'There is no battery, so no current flows.'
    case 'loose-end':
      return `${notice.part} has an unconnected end, so no current flows through it.`
  }
}
