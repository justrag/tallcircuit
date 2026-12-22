import { align, diff } from '#/domain/changes'
import type { Circuit } from '#/domain/circuit'
import { createCircuit, type CreateCircuitInput } from './createCircuit'

/** One question to the AI and its real answer. */
export type RecordedStep = { readonly prompt: string; readonly call: CreateCircuitInput; readonly text: string }

/** Real answers that can be played again without the AI. A test checks that they match the original recording. */
export type Recording = {
  readonly id: string
  readonly title: string
  /** The first draws a circuit. Each one after it changes the circuit from the one before. */
  readonly steps: readonly [RecordedStep, ...RecordedStep[]]
}

export const RECORDED_FROM = 'Claude Haiku 5.5 on 22 December 2026'

export const recordings: readonly Recording[] = [
  {
    id: 'change',
    title: 'Draw a circuit, then change it',
    steps: [
      {
        prompt: 'A 9 V battery feeds a 100 Ω resistor, followed by 220 Ω and 330 Ω resistors in parallel.',
        call: { parts: [
          { kind: 'battery', name: 'V1', assumed: false, volts: 9, positive: 'in', negative: 'gnd' },
          { kind: 'resistor', name: 'R1', assumed: false, ohms: 100, from: 'in', to: 'mid' },
          { kind: 'resistor', name: 'R2', assumed: false, ohms: 220, from: 'mid', to: 'gnd' },
          { kind: 'resistor', name: 'R3', assumed: false, ohms: 330, from: 'mid', to: 'gnd' },
        ] },
        text: 'I drew the circuit. Select Solve to see the results.',
      },
      {
        prompt: 'Put a switch in the 330 ohm branch and make the battery 12 V.',
        call: { parts: [
          { kind: 'battery', name: 'V1', assumed: false, volts: 12, positive: 'p', negative: 'n' },
          { kind: 'resistor', name: 'R1', assumed: false, ohms: 100, from: 'p', to: 'm' },
          { kind: 'resistor', name: 'R2', assumed: false, ohms: 220, from: 'm', to: 'n' },
          { kind: 'resistor', name: 'R3', assumed: false, ohms: 330, from: 'm', to: 'x' },
          { kind: 'switch', name: 'S1', assumed: true, closed: false, from: 'x', to: 'n' },
        ] },
        text: 'I proposed setting the battery V1 to 12 V and adding switch S1 in series with the 330 ohm resistor R3. I chose S1 to start open, since the description didn\'t say, so you may want to check its state. Select Solve to see the results.',
      },
    ],
  },
  {
    id: 'bridge',
    title: 'A Wheatstone bridge',
    steps: [
      {
        prompt: 'Wheatstone bridge on a 10 V battery. Left side: 100 Ω on top, 300 Ω below. Right side: 200 Ω on top, 100 Ω below. A 50 Ω resistor joins the two midpoints.',
        call: { parts: [
          { kind: 'battery', name: 'V1', assumed: false, volts: 10, positive: 'top', negative: 'bottom' },
          { kind: 'resistor', name: 'R1', assumed: false, ohms: 100, from: 'top', to: 'midL' },
          { kind: 'resistor', name: 'R2', assumed: false, ohms: 300, from: 'midL', to: 'bottom' },
          { kind: 'resistor', name: 'R3', assumed: false, ohms: 200, from: 'top', to: 'midR' },
          { kind: 'resistor', name: 'R4', assumed: false, ohms: 100, from: 'midR', to: 'bottom' },
          { kind: 'resistor', name: 'R5', assumed: false, ohms: 50, from: 'midL', to: 'midR' },
        ] },
        text: 'The Wheatstone bridge is drawn with the 10 V battery across the top and bottom points, and select Solve to see the results.',
      },
    ],
  },
  {
    id: 'missing-values',
    title: 'A description without values',
    steps: [
      {
        prompt: 'a battery, a closed switch and a lamp in one loop',
        call: { parts: [
          { kind: 'battery', name: 'V1', assumed: true, volts: 9, positive: 'a', negative: 'b' },
          { kind: 'switch', name: 'S1', assumed: false, closed: true, from: 'a', to: 'c' },
          { kind: 'lamp', name: 'L1', assumed: true, ratedVolts: 12, ratedWatts: 6, from: 'c', to: 'b' },
        ] },
        text: 'The circuit is drawn with a 9 V battery and a lamp rated 12 V and 6 W, which I chose because you did not give those values. Select Solve to see the results.',
      },
    ],
  },
]

/** Whether two circuits have the same parts, values and connections, whatever their IDs. */
const isSame = (circuit: Circuit, call: CreateCircuitInput) => {
  const recorded = createCircuit(call)
  if (!recorded.ok) return false
  const aligned = align(circuit, recorded.value, ({ name }) => circuit.components.find((part) => part.name === name))
  return diff(circuit, aligned.circuit).length === 0
}

/** The step to play next. There is none if the user has changed the circuit, because the answer would not fit it. */
export const nextStep = ({ steps }: Recording, circuit: Circuit | undefined): RecordedStep | undefined => {
  if (!circuit || circuit.components.length === 0) return steps[0]
  return steps.find((_, index) => {
    const before = steps[index - 1]
    return before !== undefined && isSame(circuit, before.call)
  })
}
