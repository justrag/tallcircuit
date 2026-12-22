import { terminalsOnNet, type Circuit, type Component, type ComponentId, type NetId, type PartKind, type TerminalName } from './circuit'
import { firstFree } from './names'

/** What a part is, apart from its connections. */
export type Properties = { readonly name: string; readonly assumed?: boolean } & PartKind

type Ends = Component['terminals']

export type Change = { readonly id: string; readonly componentId: ComponentId } & (
  | { readonly kind: 'add'; readonly component: Component }
  | { readonly kind: 'remove'; readonly component: Component }
  | { readonly kind: 'update'; readonly before: Properties; readonly after: Properties }
  | { readonly kind: 'rewire'; readonly before: Ends; readonly after: Ends }
)

const ENDS: readonly TerminalName[] = ['a', 'b']

export const propertiesOf = (part: Component): Properties => {
  const { name, assumed } = part
  const about = { name, ...(assumed ? { assumed } : {}) }
  switch (part.kind) {
    case 'battery': return { ...about, kind: part.kind, volts: part.volts }
    case 'resistor': return { ...about, kind: part.kind, ohms: part.ohms }
    case 'lamp': return { ...about, kind: part.kind, ratedVolts: part.ratedVolts, ratedWatts: part.ratedWatts }
    case 'switch': return { ...about, kind: part.kind, closed: part.closed }
  }
}

const sameProperties = (p: Properties, q: Properties) => JSON.stringify(p) === JSON.stringify(q)
const sameEnds = (p: Ends, q: Ends) => p.a === q.a && p.b === q.b
const flipped = ({ a, b }: Ends): Ends => ({ a: b, b: a })

/** Pairs each net of one circuit with the net of the other that shares the most ends with it. */
const pairNets = (pairs: readonly (readonly [Component, Component])[], nets: ReadonlySet<NetId>, known: ReadonlySet<NetId>): ReadonlyMap<NetId, NetId> => {
  const votes = [
    // The same ID is a hint, but not proof: an ID can be used again after its net is gone.
    ...[...nets].filter((net) => known.has(net)).map((net) => ({ net, old: net, weight: 1.5 })),
    ...pairs.flatMap(([part, old]) =>
      ENDS.map((end) => ({ net: part.terminals[end], old: old.terminals[end], weight: part.kind === 'battery' ? 2 : 1 }))),
  ]
  const totals = votes.reduce<ReadonlyMap<string, (typeof votes)[number]>>((sums, vote) => {
    const key = JSON.stringify([vote.net, vote.old])
    return new Map([...sums, [key, { ...vote, weight: vote.weight + (sums.get(key)?.weight ?? 0) }]])
  }, new Map())
  return [...totals.values()]
    .toSorted((p, q) => q.weight - p.weight)
    .reduce<ReadonlyMap<NetId, NetId>>(
      (chosen, { net, old }) => (chosen.has(net) || [...chosen.values()].includes(old) ? chosen : new Map([...chosen, [net, old]])),
      new Map(),
    )
}

export type Aligned = {
  readonly circuit: Circuit
  /** The new ID of each part of the circuit that was aligned. */
  readonly ids: ReadonlyMap<ComponentId, ComponentId>
  readonly netIds: ReadonlyMap<NetId, NetId>
}

/**
 * Gives parts and nets of a new circuit the IDs they had before, so that the two can be compared.
 * `partBefore` finds the part that a part used to be, if any. A resistor, lamp or switch that is only turned
 * round is turned back, because that makes no difference.
 */
export const align = (before: Circuit, after: Circuit, partBefore: (part: Component) => Component | undefined): Aligned => {
  const matches = after.components.reduce<ReadonlyMap<ComponentId, Component>>((found, part) => {
    const old = partBefore(part)
    const isUsable = old && old.kind === part.kind && ![...found.values()].includes(old)
    return isUsable ? new Map([...found, [part.id, old]]) : found
  }, new Map())
  const pairs = after.components.flatMap((part) => {
    const old = matches.get(part.id)
    return old ? [[part, old] as const] : []
  })
  const nets = new Set(after.components.flatMap(({ terminals: { a, b } }) => [a, b]))
  const known = new Set(before.nets.map(({ id }) => id))

  const firstTry = pairNets(pairs, nets, known)
  const agreement = ({ a, b }: Ends, old: Component) =>
    Number(firstTry.get(a) === old.terminals.a) + Number(firstTry.get(b) === old.terminals.b)
  const isTurned = (part: Component) => {
    const old = matches.get(part.id)
    return part.kind !== 'battery' && old !== undefined && agreement(flipped(part.terminals), old) > agreement(part.terminals, old)
  }
  const turned = after.components.map((part): Component => (isTurned(part) ? { ...part, terminals: flipped(part.terminals) } : part))
  const paired = pairNets(turned.flatMap((part) => {
    const old = matches.get(part.id)
    return old ? [[part, old] as const] : []
  }), nets, known)

  const netIds = [...nets].reduce<ReadonlyMap<NetId, NetId>>(
    (ids, net) => new Map([...ids, [net, paired.get(net) ?? firstFree('net-', [...known, ...ids.values()])]]), new Map())
  const ids = after.components.reduce<ReadonlyMap<ComponentId, ComponentId>>(
    (given, { id }) => new Map([...given, [id, matches.get(id)?.id ?? firstFree('part-', [...before.components.map((part) => part.id), ...given.values()])]]), new Map())
  const names = new Map([...after.nets.map((net) => [netIds.get(net.id), net] as const), ...before.nets.map((net) => [net.id, net] as const)])

  return {
    ids, netIds,
    circuit: {
      schemaVersion: 1,
      components: turned.map((part) => ({
        ...part,
        id: ids.get(part.id) ?? part.id,
        terminals: { a: netIds.get(part.terminals.a) ?? part.terminals.a, b: netIds.get(part.terminals.b) ?? part.terminals.b },
      })),
      nets: [...netIds.values()].map((id) => ({ ...names.get(id), id })),
    },
  }
}

/** Lists what changed. The circuits must use the same IDs for the same things: see `align`. */
export const diff = (before: Circuit, after: Circuit): readonly Change[] => {
  const later = new Map(after.components.map((part) => [part.id, part]))
  const earlier = new Set(before.components.map(({ id }) => id))
  return [
    ...before.components.flatMap((old): readonly Change[] => {
      const part = later.get(old.id)
      const componentId = old.id
      if (!part) return [{ id: `remove ${old.id}`, componentId, kind: 'remove', component: old }]
      const [was, is] = [propertiesOf(old), propertiesOf(part)]
      return [
        ...(sameProperties(was, is) ? [] : [{ id: `update ${old.id}`, componentId, kind: 'update', before: was, after: is } as const]),
        ...(sameEnds(old.terminals, part.terminals) ? [] : [{ id: `rewire ${old.id}`, componentId, kind: 'rewire', before: old.terminals, after: part.terminals } as const]),
      ]
    }),
    ...after.components
      .filter(({ id }) => !earlier.has(id))
      .map((component): Change => ({ id: `add ${component.id}`, componentId: component.id, kind: 'add', component })),
  ]
}

/** Applies some of the changes from `diff`. Take whole groups from `groupChanges`, or wires can be left leading nowhere. */
export const applyChanges = (circuit: Circuit, changes: readonly Change[]): Circuit => {
  const components = [
    ...circuit.components
      .filter(({ id }) => !changes.some((change) => change.kind === 'remove' && change.componentId === id))
      .map((part) =>
        changes.filter(({ componentId }) => componentId === part.id).reduce<Component>((current, change) => {
          if (change.kind === 'update') return { id: current.id, terminals: current.terminals, ...change.after }
          return change.kind === 'rewire' ? { ...current, terminals: change.after } : current
        }, part)),
    ...changes.flatMap((change) => (change.kind === 'add' ? [change.component] : [])),
  ]
  const used = new Set(components.flatMap(({ terminals: { a, b } }) => [a, b]))
  const known = new Set(circuit.nets.map(({ id }) => id))
  return {
    schemaVersion: 1,
    components,
    nets: [...circuit.nets.filter(({ id }) => used.has(id)), ...[...used].filter((id) => !known.has(id)).map((id) => ({ id }))],
  }
}

const leaves = (change: Change): readonly NetId[] => {
  switch (change.kind) {
    case 'remove': return ENDS.map((end) => change.component.terminals[end])
    case 'rewire': return ENDS.filter((end) => change.before[end] !== change.after[end]).map((end) => change.before[end])
    case 'add': case 'update': return []
  }
}
const joins = (change: Change): readonly NetId[] => {
  switch (change.kind) {
    case 'add': return ENDS.map((end) => change.component.terminals[end])
    case 'rewire': return ENDS.filter((end) => change.before[end] !== change.after[end]).map((end) => change.after[end])
    case 'remove': case 'update': return []
  }
}
const nameGivenUp = (change: Change) => (change.kind === 'remove' ? change.component.name : change.kind === 'update' ? change.before.name : undefined)
const nameTaken = (change: Change) => (change.kind === 'add' ? change.component.name : change.kind === 'update' ? change.after.name : undefined)

/** True if one of these changes gives a part a name that another of them has to free first. */
export const sharesName = (changes: readonly Change[]): boolean =>
  changes.some((change) => changes.some((other) => other !== change && nameTaken(change) !== undefined && nameTaken(change) === nameGivenUp(other)))

/** Joins groups that have a member in common with `linked`. */
const merge = (groups: readonly (readonly Change[])[], linked: readonly Change[]): readonly (readonly Change[])[] => {
  if (linked.length < 2) return groups
  const isTouched = (group: readonly Change[]) => group.some((change) => linked.includes(change))
  const first = groups.findIndex(isTouched)
  return groups.flatMap((group, index) => (index === first ? [groups.filter(isTouched).flat()] : isTouched(group) ? [] : [group]))
}

/**
 * Splits changes into groups that can be accepted separately. Changes are in one group if accepting only some
 * of them could leave a wire that leads nowhere, or two parts with the same name.
 */
export const groupChanges = (before: Circuit, changes: readonly Change[]): readonly (readonly Change[])[] => {
  const nets = new Set(changes.flatMap((change) => [...leaves(change), ...joins(change)]))
  const byNet = [...nets].map((net) => {
    const leaving = changes.filter((change) => leaves(change).includes(net))
    const joining = changes.filter((change) => joins(change).includes(net))
    const staying = terminalsOnNet(before, net).length - leaving.flatMap(leaves).filter((left) => left === net).length
    const isSafe = staying > 1 || (staying === 1 && leaving.length === 0)
    return isSafe ? [] : [...new Set([...leaving, ...joining])]
  })
  const byName = changes.flatMap((change) => {
    const name = nameTaken(change)
    return name === undefined ? [] : [[change, ...changes.filter((other) => other !== change && nameGivenUp(other) === name)]]
  })
  return [...byNet, ...byName].reduce(merge, changes.map((change) => [change]))
}
