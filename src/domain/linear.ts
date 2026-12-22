/** One equation: a coefficient for each unknown, followed by the value they add up to. */
export type Equation = readonly number[]

const indexOfLargest = (values: readonly number[]): number =>
  values.reduce(
    (best, value, index) => (Math.abs(value) > Math.abs(values[best] ?? 0) ? index : best),
    0,
  )

/**
 * Removes one unknown from every equation except its own.
 * Returns undefined if no remaining equation contains that unknown.
 */
const eliminate = (
  equations: readonly Equation[],
  unknown: number,
): readonly Equation[] | undefined => {
  // Of the equations not used yet, pick the one with the largest coefficient.
  // Dividing by a large number keeps rounding errors small.
  const chosen =
    unknown + indexOfLargest(equations.slice(unknown).map((equation) => equation[unknown] ?? 0))
  const chosenEquation = equations[chosen]
  const pivot = chosenEquation?.[unknown] ?? 0
  if (!chosenEquation || pivot === 0) return undefined

  // Scale it so this unknown has coefficient 1, and move it into position.
  const own = chosenEquation.map((value) => value / pivot)
  const reordered = equations.with(chosen, equations[unknown] ?? own).with(unknown, own)

  // Subtract it from the others, so the unknown disappears from them.
  return reordered.map((equation, index) => {
    const factor = equation[unknown] ?? 0
    if (index === unknown || factor === 0) return equation
    return equation.map((value, column) => value - factor * (own[column] ?? 0))
  })
}

/**
 * Solves linear equations by Gauss–Jordan elimination with partial pivoting.
 * Expects as many equations as unknowns. Returns undefined if there is no single answer.
 */
export const solveEquations = (equations: readonly Equation[]): readonly number[] | undefined =>
  equations
    .reduce<readonly Equation[] | undefined>(
      (current, _, unknown) => current && eliminate(current, unknown),
      equations,
    )
    ?.map((equation) => equation.at(-1) ?? 0)
