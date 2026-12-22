import type { Circuit, Component, NetId } from './circuit'
import type { Problem } from './problems'

/** Parts that can carry current: everything except open switches. */
export const conductingParts = ({ components }: Circuit): readonly Component[] =>
  components.filter((part) => part.kind !== 'switch' || part.closed)

const isLoopedOnItself = ({ terminals }: Component) => terminals.a === terminals.b

/** Parts that fix the voltage between two nets: batteries, and closed switches at 0 V. */
export const voltageSources = (circuit: Circuit): readonly Component[] =>
  conductingParts(circuit).filter(
    (part) => part.kind === 'battery' || (part.kind === 'switch' && !isLoopedOnItself(part)),
  )

export type Group = {
  readonly nets: readonly NetId[]
  /** The net treated as 0 V. */
  readonly reference: NetId
  readonly hasBattery: boolean
}

/** Splits the circuit into groups of nets joined by conducting parts. */
export const groupsOf = (circuit: Circuit): readonly Group[] => {
  const parts = conductingParts(circuit)
  const merged = parts.reduce<readonly (readonly NetId[])[]>(
    (groups, { terminals: { a, b } }) => {
      const touches = (group: readonly NetId[]) => group.includes(a) || group.includes(b)
      return [...groups.filter((group) => !touches(group)), groups.filter(touches).flat()]
    },
    circuit.nets.map(({ id }) => [id]),
  )
  return merged.flatMap((nets): readonly Group[] => {
    const battery = parts.find(
      ({ kind, terminals }) => kind === 'battery' && nets.includes(terminals.b),
    )
    const reference = battery?.terminals.b ?? nets[0]
    return reference === undefined ? [] : [{ nets, reference, hasBattery: battery !== undefined }]
  })
}

type Step = { readonly part: Component; readonly fromAToB: boolean }

/** A route between two nets using only the given parts, which must not form loops. */
const findRoute = (
  parts: readonly Component[],
  from: NetId,
  to: NetId,
): readonly Step[] | undefined => {
  if (from === to) return []
  return parts
    .filter(({ terminals }) => terminals.a === from || terminals.b === from)
    .map((part): readonly Step[] | undefined => {
      const fromAToB = part.terminals.a === from
      const rest = findRoute(
        parts.filter(({ id }) => id !== part.id),
        fromAToB ? part.terminals.b : part.terminals.a,
        to,
      )
      return rest && [{ part, fromAToB }, ...rest]
    })
    .find((route) => route !== undefined)
}

const voltsOf = (part: Component): number => (part.kind === 'battery' ? part.volts : 0)

/** Explains what is wrong with a loop that contains no resistance. */
const loopProblem = (closing: Component, route: readonly Step[]): Problem => {
  const parts = [closing, ...route.map(({ part }) => part)].map(({ name }) => name)
  // Walk once around the loop, noting how much each battery raises or lowers the voltage.
  const changes = [
    voltsOf(closing),
    ...route.map(({ part, fromAToB }) => (fromAToB ? -voltsOf(part) : voltsOf(part))),
  ].filter((change) => change !== 0)
  const total = changes.reduce((sum, change) => sum + change, 0)
  const largest = Math.max(0, ...changes.map(Math.abs))

  if (Math.abs(total) <= 1e-9 * largest) return { kind: 'undetermined-current', parts }
  const allPushTheSameWay = changes.every((change) => Math.sign(change) === Math.sign(total))
  return { kind: allPushTheSameWay ? 'short-circuit' : 'conflicting-batteries', parts }
}

/** Finds loops made only of batteries and closed switches. These have no valid solution. */
export const findSourceLoops = (circuit: Circuit): readonly Problem[] => {
  const live = new Set(
    groupsOf(circuit).filter(({ hasBattery }) => hasBattery).flatMap(({ nets }) => nets),
  )
  return voltageSources(circuit)
    .filter(({ terminals }) => live.has(terminals.a))
    .reduce<{ readonly tree: readonly Component[]; readonly problems: readonly Problem[] }>(
      ({ tree, problems }, part) => {
        const route = findRoute(tree, part.terminals.a, part.terminals.b)
        return route
          ? { tree, problems: [...problems, loopProblem(part, route)] }
          : { tree: [...tree, part], problems }
      },
      { tree: [], problems: [] },
    ).problems
}
