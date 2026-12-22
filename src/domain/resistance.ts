import type { PartKind } from './circuit'

/** Resistance in ohms, or undefined for parts that are not resistive. */
export const resistanceOf = (part: PartKind): number | undefined => {
  switch (part.kind) {
    case 'resistor':
      return part.ohms
    case 'lamp':
      return part.ratedVolts ** 2 / part.ratedWatts
    case 'battery':
    case 'switch':
      return undefined
  }
}
