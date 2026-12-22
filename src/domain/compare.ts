import type { Circuit, Component, NetId, PartKind } from './circuit'

const near = (p: number, q: number) => Math.abs(p - q) <= 1e-6 * Math.max(Math.abs(p), Math.abs(q))

/** True if two parts are of the same kind and have the same value, allowing for rounding. */
export const sameKind = (p: PartKind, q: PartKind): boolean => {
  switch (p.kind) {
    case 'battery': return q.kind === 'battery' && near(p.volts, q.volts)
    case 'resistor': return q.kind === 'resistor' && near(p.ohms, q.ohms)
    case 'lamp': return q.kind === 'lamp' && near(p.ratedVolts, q.ratedVolts) && near(p.ratedWatts, q.ratedWatts)
    case 'switch': return q.kind === 'switch' && p.closed === q.closed
  }
}

type Pairs = ReadonlyMap<NetId, NetId>

/** Adds a pair of nets, unless either one is already paired with something else. */
const pair = (pairs: Pairs | undefined, p: NetId, q: NetId): Pairs | undefined => {
  if (!pairs) return undefined
  if (pairs.has(p)) return pairs.get(p) === q ? pairs : undefined
  return [...pairs.values()].includes(q) ? undefined : new Map([...pairs, [p, q]])
}

const match = (left: readonly Component[], right: readonly Component[], pairs: Pairs): boolean => {
  const [part, ...rest] = left
  if (!part) return right.length === 0
  return right.some((other) => {
    if (!sameKind(part, other)) return false
    const { a, b } = part.terminals
    const others = right.filter((candidate) => candidate !== other)
    const straight = pair(pair(pairs, a, other.terminals.a), b, other.terminals.b)
    // Only a battery works differently when turned round.
    const turned = part.kind === 'battery' ? undefined : pair(pair(pairs, a, other.terminals.b), b, other.terminals.a)
    return [straight, turned].some((next) => next !== undefined && match(rest, others, next))
  })
}

/** True if two circuits have the same parts, values and connections, whatever their IDs, names and positions. */
export const sameCircuit = (p: Circuit, q: Circuit): boolean =>
  p.components.length === q.components.length && match(p.components, q.components, new Map())
