import type { Circuit, Component } from './circuit'
import type { Problem } from './problems'
import { resistanceOf } from './resistance'

export const LIMITS = {
  parts: 100,
  nameLength: 30,
  ohms: { min: 0.1, max: 1e8 },
  volts: { min: 1e-3, max: 1e3 },
} as const

type Range = { readonly min: number; readonly max: number }

/** False for NaN and infinity as well as for values that are too small or too large. */
const within = (value: number, { min, max }: Range): boolean => value >= min && value <= max

const hasValidValue = (part: Component): boolean => {
  switch (part.kind) {
    case 'battery':
      return within(part.volts, LIMITS.volts)
    case 'resistor':
      return within(part.ohms, LIMITS.ohms)
    case 'lamp':
      return (
        within(part.ratedVolts, LIMITS.volts) &&
        part.ratedWatts > 0 &&
        within(resistanceOf(part) ?? NaN, LIMITS.ohms)
      )
    case 'switch':
      return true
  }
}

/** Rejects control characters: a line break in a name could add commands to a SPICE file. */
const hasValidName = ({ name }: Component): boolean =>
  name.trim().length > 0 && name.length <= LIMITS.nameLength && !/\p{C}|\p{Zl}|\p{Zp}/u.test(name)

export const validate = (circuit: Circuit): readonly Problem[] => {
  const { components } = circuit
  const nets = new Set(circuit.nets.map(({ id }) => id))
  const isRepeat = (part: Component, index: number) =>
    components.slice(0, index).some(({ id, name }) => id === part.id || name === part.name)

  return [
    ...(components.length > LIMITS.parts
      ? [{ kind: 'too-many-parts', limit: LIMITS.parts } as const]
      : []),
    ...components.flatMap((part, index): readonly Problem[] => [
      ...(hasValidName(part) ? [] : [{ kind: 'invalid-name', part: part.name } as const]),
      ...(isRepeat(part, index) ? [{ kind: 'duplicate-part', part: part.name } as const] : []),
      ...(nets.has(part.terminals.a) && nets.has(part.terminals.b)
        ? []
        : [{ kind: 'unknown-net', part: part.name } as const]),
      ...(hasValidValue(part) ? [] : [{ kind: 'value-out-of-range', part: part.name } as const]),
    ]),
  ]
}
