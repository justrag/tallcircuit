import { terminalsOnNet, type Circuit, type Component, type Terminal, type TerminalName } from './circuit'
import { outwards, type CircuitDocument, type PlacedPart } from './document'

/** One end of a part, with words that say which one it is. */
export type End = Terminal & { readonly text: string }

const sideName = (component: Component, terminal: TerminalName, part: PlacedPart): string => {
  if (component.kind === 'battery') return terminal === 'a' ? '+ side' : '− side'
  const { x, y } = outwards(part, terminal)
  return `${y < 0 ? 'top' : y > 0 ? 'bottom' : x < 0 ? 'left' : 'right'} end`
}

export const isSameEnd = (p: Terminal, q: Terminal): boolean => p.componentId === q.componentId && p.terminal === q.terminal

const netAt = (circuit: Circuit, { componentId, terminal }: Terminal) =>
  circuit.components.find(({ id }) => id === componentId)?.terminals[terminal]

/** Every end on the diagram, named by where it is drawn. */
export const endsOf = ({ circuit, placement }: CircuitDocument): readonly End[] =>
  circuit.components.flatMap((component) => {
    const part = placement.parts[component.id]
    return part
      ? (['a', 'b'] as const).map((terminal) => ({ componentId: component.id, terminal, text: `${component.name}, ${sideName(component, terminal, part)}` }))
      : []
  })

export type Connections = {
  /** The ends already joined to this one. */
  readonly joined: readonly End[]
  /** The ends it can still be joined to. The other end of the same part comes last, because that is rarely wanted. */
  readonly available: readonly End[]
}

export const connectionsOf = (document: CircuitDocument, end: Terminal): Connections => {
  const net = netAt(document.circuit, end)
  const others = endsOf(document).filter((other) => !isSameEnd(other, end))
  const available = others.filter((other) => netAt(document.circuit, other) !== net)
  const isOwn = (other: End) => other.componentId === end.componentId
  return {
    joined: others.filter((other) => netAt(document.circuit, other) === net),
    available: [...available.filter((other) => !isOwn(other)), ...available.filter(isOwn)],
  }
}

/** The end someone most likely wants to connect next: a loose one, on the given part if there is one. */
export const nextEnd = (document: CircuitDocument, componentId?: string): End | undefined => {
  const all = endsOf(document)
  const own = all.filter((end) => end.componentId === componentId)
  const ends = own.length > 0 ? own : all
  const isLoose = (end: End) => {
    const net = netAt(document.circuit, end)
    return net !== undefined && terminalsOnNet(document.circuit, net).length === 1
  }
  return ends.find(isLoose) ?? ends[0]
}
