import { terminalsOnNet, type Circuit, type Component, type ComponentId, type NetId } from './circuit'
import { solveEquations, type Equation } from './linear'
import type { Notice, Problem } from './problems'
import { resistanceOf } from './resistance'
import { fail, succeed, type Result } from './result'
import { findSourceLoops, groupsOf, voltageSources } from './topology'
import { validate } from './validate'

export type PartResult = {
  /** Voltage at terminal a minus terminal b. Undefined between unconnected groups. */
  readonly volts: number | undefined
  /** Current flowing through the part from terminal a to terminal b. */
  readonly amps: number
  /** Power used. Negative when a battery supplies power. */
  readonly watts: number
}

export type Solution = {
  readonly parts: ReadonlyMap<ComponentId, PartResult>
  /** Resistance seen by the battery, if there is exactly one. */
  readonly totalResistance: number | 'open circuit' | undefined
  readonly notices: readonly Notice[]
}

/** Results smaller than this fraction of the battery voltage are rounding noise. */
const NOISE = 1e-12
/** How closely the final checks must balance, relative to the largest value involved. */
const TOLERANCE = 1e-6

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0)

type Unknowns = {
  /** Nets whose voltage we need to find. */
  readonly nets: readonly NetId[]
  /** Batteries and closed switches whose current we need to find. */
  readonly sources: readonly Component[]
}

const unknownsOf = (circuit: Circuit): Unknowns => {
  const live = groupsOf(circuit).filter(({ hasBattery }) => hasBattery)
  const liveNets = new Set(live.flatMap(({ nets }) => nets))
  return {
    nets: live.flatMap(({ nets, reference }) => nets.filter((net) => net !== reference)),
    sources: voltageSources(circuit).filter(({ terminals }) => liveNets.has(terminals.a)),
  }
}

/** +1 if current through the part leaves this net, −1 if it arrives, 0 if it does neither. */
const directionAt = ({ terminals }: Component, net: NetId): number =>
  (terminals.a === net ? 1 : 0) - (terminals.b === net ? 1 : 0)

/** Kirchhoff's current law: the currents leaving a net add up to zero. */
const currentEquation = (circuit: Circuit, unknowns: Unknowns, net: NetId): Equation => {
  const resistive = circuit.components.flatMap((part) => {
    const ohms = resistanceOf(part)
    const direction = directionAt(part, net)
    return ohms === undefined || direction === 0 ? [] : [{ part, perVolt: direction / ohms }]
  })
  return [
    ...unknowns.nets.map((other) =>
      sum(resistive.map(({ part, perVolt }) => perVolt * directionAt(part, other))),
    ),
    ...unknowns.sources.map((source) => directionAt(source, net)),
    0,
  ]
}

/** A battery or closed switch fixes the voltage between its two terminals. */
const voltageEquation = (unknowns: Unknowns, source: Component): Equation => [
  ...unknowns.nets.map((net) => directionAt(source, net)),
  ...unknowns.sources.map(() => 0),
  source.kind === 'battery' ? source.volts : 0,
]

const batteriesIn = (circuit: Circuit) =>
  circuit.components.flatMap((part) => (part.kind === 'battery' ? [part] : []))

const resultsFor = (
  circuit: Circuit,
  unknowns: Unknowns,
  answers: readonly number[],
): ReadonlyMap<ComponentId, PartResult> => {
  const voltageAt = new Map(unknowns.nets.map((net, index) => [net, answers[index] ?? 0]))
  const sourceAmps = new Map(
    unknowns.sources.map(({ id }, index) => [id, answers[unknowns.nets.length + index] ?? 0]),
  )
  const groups = groupsOf(circuit)
  const noise = NOISE * sum(batteriesIn(circuit).map(({ volts }) => volts))
  const clean = (value: number) => (Math.abs(value) <= noise ? 0 : value)

  return new Map(
    circuit.components.map((part) => {
      const { a, b } = part.terminals
      const connected = groups.some(({ nets }) => nets.includes(a) && nets.includes(b))
      const volts = clean((voltageAt.get(a) ?? 0) - (voltageAt.get(b) ?? 0))
      const ohms = resistanceOf(part)
      const amps = clean(ohms === undefined ? (sourceAmps.get(part.id) ?? 0) : volts / ohms)
      return [part.id, { volts: connected ? volts : undefined, amps, watts: volts * amps }]
    }),
  )
}

/** Checks the answer against physics, without relying on how it was calculated. */
const isBalanced = (circuit: Circuit, results: ReadonlyMap<ComponentId, PartResult>): boolean => {
  const ampsOf = ({ id }: Component) => results.get(id)?.amps ?? NaN
  const totalVolts = sum(batteriesIn(circuit).map(({ volts }) => volts))
  const conductance = sum(circuit.components.map((part) => 1 / (resistanceOf(part) ?? Infinity)))
  // Voltages are rounded, so currents can be off by about this much even when they should be zero.
  // This matters when batteries almost cancel out and every current is tiny.
  const roundingAmps = NOISE * totalVolts * conductance
  const balances = (values: readonly number[], largest: number, rounding: number) =>
    Math.abs(sum(values)) <= TOLERANCE * largest + rounding

  const largestCurrent = Math.max(0, ...circuit.components.map((part) => Math.abs(ampsOf(part))))
  const watts = [...results.values()].map((result) => result.watts)
  return (
    circuit.nets.every(({ id }) =>
      balances(circuit.components.map((part) => directionAt(part, id) * ampsOf(part)), largestCurrent, roundingAmps),
    ) && balances(watts, sum(watts.map(Math.abs)), roundingAmps * totalVolts)
  )
}

const totalResistanceOf = (
  circuit: Circuit,
  results: ReadonlyMap<ComponentId, PartResult>,
): Solution['totalResistance'] => {
  const [battery, ...others] = batteriesIn(circuit)
  if (!battery || others.length > 0) return undefined
  const supplied = -(results.get(battery.id)?.amps ?? 0)
  return supplied === 0 ? 'open circuit' : battery.volts / supplied
}

const noticesFor = (circuit: Circuit): readonly Notice[] => [
  ...(batteriesIn(circuit).length === 0 ? [{ kind: 'no-battery' } as const] : []),
  ...circuit.components
    .filter(({ terminals }) =>
      [terminals.a, terminals.b].some((net) => terminalsOnNet(circuit, net).length === 1),
    )
    .map(({ name }) => ({ kind: 'loose-end', part: name }) as const),
]

/** Finds the voltage, current and power of every part, using modified nodal analysis. */
export const solve = (circuit: Circuit): Result<Solution, readonly Problem[]> => {
  const invalid = validate(circuit)
  if (invalid.length > 0) return fail(invalid)

  const loops = findSourceLoops(circuit)
  if (loops.length > 0) return fail(loops)

  const unknowns = unknownsOf(circuit)
  const answers = solveEquations([
    ...unknowns.nets.map((net) => currentEquation(circuit, unknowns, net)),
    ...unknowns.sources.map((source) => voltageEquation(unknowns, source)),
  ])
  if (!answers) return fail([{ kind: 'internal' }])

  const parts = resultsFor(circuit, unknowns, answers)
  if (!isBalanced(circuit, parts)) return fail([{ kind: 'internal' }])

  return succeed({
    parts,
    totalResistance: totalResistanceOf(circuit, parts),
    notices: noticesFor(circuit),
  })
}

/** How brightly a lamp glows: 1 at its rated power, more if it is overloaded. */
export const glowOf = (part: Component, { watts }: PartResult): number | undefined =>
  part.kind === 'lamp' ? watts / part.ratedWatts : undefined
