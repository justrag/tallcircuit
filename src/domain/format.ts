import type { PartKind } from './circuit'

const PREFIXES = [
  { factor: 1e6, symbol: 'M' },
  { factor: 1e3, symbol: 'k' },
  { factor: 1, symbol: '' },
  { factor: 1e-3, symbol: 'm' },
  { factor: 1e-6, symbol: 'µ' },
] as const

/** Formats a value with an SI prefix and up to four significant digits by default: 4700, 'Ω' → "4.7 kΩ". */
export const formatQuantity = (value: number, unit: string, digits = 4): string => {
  if (value === 0) return `0 ${unit}`
  // Round first, so 999.99 becomes 1 k rather than 1000.
  const rounded = Number(value.toPrecision(digits))
  const size = Math.abs(rounded)
  const prefix = PREFIXES.find(({ factor }) => size >= factor) ?? { factor: 1e-6, symbol: 'µ' }
  return `${Number((rounded / prefix.factor).toPrecision(digits))} ${prefix.symbol}${unit}`
}

export const describeValue = (part: PartKind): string => {
  switch (part.kind) {
    case 'battery':
      return formatQuantity(part.volts, 'V')
    case 'resistor':
      return formatQuantity(part.ohms, 'Ω')
    case 'lamp':
      return `${formatQuantity(part.ratedVolts, 'V')}, ${formatQuantity(part.ratedWatts, 'W')}`
    case 'switch':
      return part.closed ? 'closed' : 'open'
  }
}
