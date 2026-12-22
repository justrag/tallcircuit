import type { Circuit, Component, ComponentId, NetId } from './circuit'
import { resistanceOf } from './resistance'
import { groupsOf, voltageSources } from './topology'

export type SpiceNames = {
  readonly nodes: ReadonlyMap<NetId, string>
  readonly elements: ReadonlyMap<ComponentId, string>
}

/** Parts that appear in the file. Open switches, and switches joined to themselves, do nothing. */
const exportedParts = (circuit: Circuit): readonly Component[] => {
  const sources = new Set(voltageSources(circuit).map(({ id }) => id))
  return circuit.components.filter(
    (part) => resistanceOf(part) !== undefined || sources.has(part.id),
  )
}

/**
 * SPICE limits which names are allowed, so parts and nets are numbered instead.
 * Every group's reference net becomes node 0, because SPICE needs one ground for everything.
 */
export const spiceNames = (circuit: Circuit): SpiceNames => {
  const references = new Set(groupsOf(circuit).map(({ reference }) => reference))
  const parts = exportedParts(circuit)
  const number = (chosen: readonly Component[], letter: string) =>
    chosen.map(({ id }, index) => [id, `${letter}${index + 1}`] as const)
  return {
    nodes: new Map(
      circuit.nets.map(({ id }, index) => [id, references.has(id) ? '0' : `n${index + 1}`]),
    ),
    elements: new Map([
      ...number(parts.filter((part) => resistanceOf(part) !== undefined), 'R'),
      ...number(parts.filter((part) => resistanceOf(part) === undefined), 'V'),
    ]),
  }
}

const printable = (name: string): string => name.replace(/\p{C}|\p{Zl}|\p{Zp}/gu, ' ')

export const toSpice = (circuit: Circuit): string => {
  const { nodes, elements } = spiceNames(circuit)
  const lines = exportedParts(circuit).map((part) => {
    const value = resistanceOf(part) ?? (part.kind === 'battery' ? part.volts : 0)
    const words = [
      elements.get(part.id),
      nodes.get(part.terminals.a),
      nodes.get(part.terminals.b),
      value,
      `; ${printable(part.name)} (${part.kind})`,
    ]
    return words.join(' ')
  })
  return ['TallCircuit', ...lines, '.op', '.end', ''].join('\n')
}
