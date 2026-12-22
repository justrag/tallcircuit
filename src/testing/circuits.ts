import * as fc from 'fast-check'
import { circuitFrom, type Circuit, type Component } from '#/domain/circuit'

/** Short builders for tests. The part's name doubles as its ID. */
export const battery = (name: string, volts: number, a: string, b: string): Component => ({
  id: name, name, kind: 'battery', volts, terminals: { a, b },
})
export const resistor = (name: string, ohms: number, a: string, b: string): Component => ({
  id: name, name, kind: 'resistor', ohms, terminals: { a, b },
})
export const lamp = (name: string, ratedVolts: number, ratedWatts: number, a: string, b: string): Component => ({
  id: name, name, kind: 'lamp', ratedVolts, ratedWatts, terminals: { a, b },
})
export const toggle = (name: string, closed: boolean, a: string, b: string): Component => ({
  id: name, name, kind: 'switch', closed, terminals: { a, b },
})

const net = fc.constantFrom('p', 'q', 'r', 's', 't', 'u')
/** Spread evenly over orders of magnitude, so small and large values are equally likely. */
const magnitude = (from: number, to: number) =>
  fc.double({ min: from, max: to, noNaN: true }).map((exponent) => 10 ** exponent)

const part = fc.oneof(
  { weight: 5, arbitrary: fc.tuple(magnitude(-0.9, 7.9), net, net).map(([ohms, a, b]) => (name: string) => resistor(name, ohms, a, b)) },
  { weight: 2, arbitrary: fc.tuple(magnitude(-1, 2.5), net, net).map(([volts, a, b]) => (name: string) => battery(name, volts, a, b)) },
  { weight: 1, arbitrary: fc.tuple(net, net).map(([a, b]) => (name: string) => lamp(name, 12, 6, a, b)) },
  { weight: 2, arbitrary: fc.tuple(fc.boolean(), net, net).map(([closed, a, b]) => (name: string) => toggle(name, closed, a, b)) },
)

/** Any circuit at all, sensible or not. */
export const anyCircuit: fc.Arbitrary<Circuit> = fc
  .array(part, { maxLength: 12 })
  .map((parts) => circuitFrom(parts.map((build, index) => build(`P${index + 1}`))))
