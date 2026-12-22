import { circuitFrom, terminalsOnNet, type Circuit, type Component, type PartKind } from './circuit'
import { describeProblem } from './problems'
import { fail, succeed, type Result } from './result'
import { validate } from './validate'

/** A part as described in words: it names the points it is connected to, and has no IDs. */
export type DescribedPart = {
  readonly name: string
  readonly a: string
  readonly b: string
  readonly assumed: boolean
} & PartKind

/** Two names that differ only in case or outer spaces mean the same point. */
const pointKey = (name: string) => name.trim().toLowerCase()

/** Builds a circuit from described parts, or says in plain words what is wrong with them. */
export const circuitFromDescription = (parts: readonly DescribedPart[]): Result<Circuit, readonly string[]> => {
  if (parts.length === 0) return fail(['The circuit has no parts.'])
  const points = [...new Set(parts.flatMap(({ a, b }) => [pointKey(a), pointKey(b)]))]
  const netId = (point: string) => `net-${points.indexOf(pointKey(point)) + 1}`
  const circuit = circuitFrom(
    parts.map(({ a, b, assumed, name, ...kind }, index): Component => ({
      ...kind,
      id: `part-${index + 1}`,
      name: name.trim(),
      terminals: { a: netId(a), b: netId(b) },
      ...(assumed ? { assumed } : {}),
    })),
  )
  const looseEnds = parts.flatMap(({ name, a, b }) =>
    [...new Set([a, b])]
      .filter((point) => terminalsOnNet(circuit, netId(point)).length === 1)
      .map((point) => `Only ${name} is connected to the point "${point}". Every point needs at least two connections.`),
  )
  const errors = [...validate(circuit).map(describeProblem), ...looseEnds]
  return errors.length > 0 ? fail(errors) : succeed(circuit)
}
