import { circuitFrom, terminalsOnNet, type Circuit, type Component, type NetId, type PartKind } from './circuit'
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

/** Names that differ only in case or outer spaces mean the same thing. */
export const nameKey = (name: string) => name.trim().toLowerCase()

type Options = {
  /** Nets that points already have, by the key of their name. */
  readonly knownPoints?: ReadonlyMap<string, NetId>
  /** Says which parts may have an end that nothing else is connected to. */
  readonly mayBeLoose?: (part: DescribedPart) => boolean
}

/** Builds a circuit from described parts, or says in plain words what is wrong with them. */
export const circuitFromDescription = (
  parts: readonly DescribedPart[], { knownPoints = new Map(), mayBeLoose = () => false }: Options = {},
): Result<Circuit, readonly string[]> => {
  if (parts.length === 0) return fail(['The circuit has no parts.'])
  const points = [...new Set(parts.flatMap(({ a, b }) => [nameKey(a), nameKey(b)]))]
  const netId = (point: string) => knownPoints.get(nameKey(point)) ?? `${knownPoints.size > 0 ? 'new' : 'net'}-${points.indexOf(nameKey(point)) + 1}`
  const circuit = circuitFrom(
    parts.map(({ a, b, assumed, name, ...kind }, index): Component => ({
      ...kind,
      id: `part-${index + 1}`,
      name: name.trim(),
      terminals: { a: netId(a), b: netId(b) },
      ...(assumed ? { assumed } : {}),
    })),
  )
  const looseEnds = parts.filter((part) => !mayBeLoose(part)).flatMap(({ name, a, b }) =>
    [...new Set([a, b])]
      .filter((point) => terminalsOnNet(circuit, netId(point)).length === 1)
      .map((point) => `Only ${name} is connected to the point "${point}". Every point needs at least two connections.`),
  )
  const errors = [...validate(circuit).map(describeProblem), ...looseEnds]
  return errors.length > 0 ? fail(errors) : succeed(circuit)
}
