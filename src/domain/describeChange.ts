import { terminalsOnNet, type Circuit, type Component, type NetId, type TerminalName } from './circuit'
import type { Change } from './changes'
import { describeValue } from './format'

export type ChangeText = { readonly name: string; readonly label: 'New' | 'Removed' | 'Changed' | 'Rewired'; readonly details: readonly string[] }

const list = new Intl.ListFormat('en')

/** The names of the other parts joined to one end of a part. */
const neighbours = (circuit: Circuit, net: NetId, self: string): string => {
  const names = [...new Set(terminalsOnNet(circuit, net).filter(({ componentId }) => componentId !== self).map(({ componentId }) => componentId))]
    .flatMap((id) => circuit.components.filter((part) => part.id === id).map(({ name }) => name))
  return names.length === 0 ? 'nothing' : list.format(names)
}

const between = (circuit: Circuit, { id, kind, terminals }: Component): string => {
  const [a, b] = [neighbours(circuit, terminals.a, id), neighbours(circuit, terminals.b, id)]
  return kind === 'battery' ? `+ joined to ${a}; − joined to ${b}` : `one end joined to ${a}; the other to ${b}`
}

/** Says in words what a change does. `before` and `after` are the whole circuits, without and with every change. */
export const describeChange = (change: Change, before: Circuit, after: Circuit): ChangeText => {
  switch (change.kind) {
    case 'add':
      return { name: change.component.name, label: 'New', details: [`${change.component.kind}, ${describeValue(change.component)}${change.component.assumed ? ' (assumed)' : ''}`, between(after, change.component)] }
    case 'remove':
      return { name: change.component.name, label: 'Removed', details: [`${change.component.kind}, ${describeValue(change.component)}`] }
    case 'update': {
      const { before: was, after: is } = change
      const [from, to] = [describeValue(was), describeValue(is)]
      return {
        name: was.name, label: 'Changed',
        details: [
          ...(was.name === is.name ? [] : [`name: ${was.name} → ${is.name}`]),
          ...(from === to && !(was.assumed && !is.assumed) ? [] : [from === to ? `${to}, no longer assumed` : `${from} → ${to}${is.assumed ? ' (assumed)' : ''}`]),
          ...(from === to && !was.assumed && is.assumed ? [`${to}, now assumed`] : []),
        ],
      }
    }
    case 'rewire': {
      const part = after.components.find(({ id }) => id === change.componentId)
      const { before: was, after: is } = change
      const isBattery = part?.kind === 'battery'
      if (was.a === is.b && was.b === is.a) return { name: part?.name ?? '', label: 'Rewired', details: [isBattery ? 'turned round: + and − swapped' : 'turned round'] }
      const describeEnd = (end: TerminalName) => {
        const [from, to] = [neighbours(before, was[end], change.componentId), neighbours(after, is[end], change.componentId)]
        return `${isBattery ? (end === 'a' ? '+' : '−') : 'one end'}: from ${from} to ${to}`
      }
      return { name: part?.name ?? '', label: 'Rewired', details: (['a', 'b'] as const).filter((end) => was[end] !== is[end]).map(describeEnd) }
    }
  }
}
