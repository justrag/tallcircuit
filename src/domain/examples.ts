import { circuitFrom, type Circuit, type Component } from './circuit'

const battery = (name: string, volts: number, a: string, b: string): Component => ({
  id: name, name, kind: 'battery', volts, terminals: { a, b },
})
const resistor = (name: string, ohms: number, a: string, b: string): Component => ({
  id: name, name, kind: 'resistor', ohms, terminals: { a, b },
})
const lamp = (name: string, a: string, b: string): Component => ({
  id: name, name, kind: 'lamp', ratedVolts: 12, ratedWatts: 6, terminals: { a, b },
})
const toggle = (name: string, closed: boolean, a: string, b: string): Component => ({
  id: name, name, kind: 'switch', closed, terminals: { a, b },
})

export type Example = {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly circuit: Circuit
}

export const examples: readonly Example[] = [
  {
    id: 'bypass',
    title: 'Two lamps and a bypass switch',
    description: 'A 12 V battery and two 12 V, 6 W lamps in series, with a switch across the second lamp.',
    circuit: circuitFrom([
      battery('V1', 12, 'p', 'n'),
      lamp('L1', 'p', 'm'),
      lamp('L2', 'm', 'n'),
      toggle('S1', false, 'm', 'n'),
    ]),
  },
  {
    id: 'series-parallel',
    title: 'Series and parallel',
    description: 'A 9 V battery, a 100 Ω resistor, then 220 Ω and 330 Ω in parallel.',
    circuit: circuitFrom([
      battery('V1', 9, 'p', 'n'),
      resistor('R1', 100, 'p', 'm'),
      resistor('R2', 220, 'm', 'n'),
      resistor('R3', 330, 'm', 'n'),
    ]),
  },
  {
    id: 'switched-branch',
    title: 'A switch in one branch',
    description: 'The same circuit at 12 V, with a switch in the 330 Ω branch.',
    circuit: circuitFrom([
      battery('V1', 12, 'p', 'n'),
      resistor('R1', 100, 'p', 'm'),
      resistor('R2', 220, 'm', 'n'),
      toggle('S1', true, 'm', 's'),
      resistor('R3', 330, 's', 'n'),
    ]),
  },
  {
    id: 'bridge',
    title: 'Bridge',
    description: 'Two dividers joined in the middle by a 50 Ω resistor. Series and parallel rules cannot solve it.',
    circuit: circuitFrom([
      battery('V1', 10, 'p', 'n'),
      resistor('R1', 100, 'p', 'a'),
      resistor('R2', 200, 'p', 'b'),
      resistor('R3', 300, 'a', 'n'),
      resistor('R4', 100, 'b', 'n'),
      resistor('R5', 50, 'a', 'b'),
    ]),
  },
  {
    id: 'nested',
    title: 'Nested branches',
    description: 'A parallel pair inside one branch of another parallel pair, fed by two batteries in series.',
    circuit: circuitFrom([
      battery('V1', 9, 'p', 'q'),
      battery('V2', 9, 'q', 'n'),
      resistor('R1', 47, 'p', 'm'),
      resistor('R2', 1000, 'm', 'n'),
      resistor('R3', 220, 'm', 'k'),
      resistor('R4', 4700, 'k', 'n'),
      lamp('L1', 'k', 'n'),
    ]),
  },
]
