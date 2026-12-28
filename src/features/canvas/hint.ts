import { terminalsOnNet, type Circuit } from '#/domain/circuit'

/** How to connect parts, shown while any end is unconnected. */
export const connectionHint = (circuit: Circuit): string | undefined => {
  const isAlone = (netId: string) => terminalsOnNet(circuit, netId).length === 1
  const ends = circuit.components.map(({ terminals }) => [isAlone(terminals.a), isAlone(terminals.b)])
  if (!ends.flat().some(Boolean)) return undefined
  const canInsert = ends.some((part) => part.every(Boolean)) && ends.flat().some((alone) => !alone)
  return `Drag from an empty circle to another part to connect it${canInsert ? ', or drag an unconnected part onto a wire' : ''}. With the keyboard, press C.`
}
