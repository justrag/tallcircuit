import { circuitFrom } from '#/domain/circuit'
import { toggle } from './circuits'
import { exampleDocument } from './documents'

/** Worked example 2.2: a switch in the 330 Ω branch, and a 12 V battery. */
const before = exampleDocument('series-parallel')
const bottom = before.circuit.components.find(({ name }) => name === 'R3')?.terminals.b ?? ''
export const followUp = {
  before,
  after: circuitFrom([
    ...before.circuit.components.map((part) =>
      part.kind === 'battery' ? { ...part, volts: 12 } : part.name === 'R3' ? { ...part, terminals: { ...part.terminals, b: 'net-9' } } : part),
    toggle('S1', false, 'net-9', bottom),
  ]),
}
