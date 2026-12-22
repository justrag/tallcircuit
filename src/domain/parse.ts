import type { PartKind } from './circuit'
import { describeValue, formatQuantity } from './format'
import { fail, succeed, type Result } from './result'
import { hasValidValue, LIMITS } from './validate'

const FACTORS: Readonly<Record<string, number>> = { µ: 1e-6, μ: 1e-6, u: 1e-6, m: 1e-3, '': 1, k: 1e3, K: 1e3, M: 1e6 }

const UNITS = { V: /^(v|volts?)?$/i, Ω: /^(\u03a9|\u2126|r|ohms?)?$/i, W: /^(w|watts?)?$/i } as const

/** Reads "4.7k", "4,7 kΩ", "220 ohm" or "1.5V". Capital M is mega and small m is milli. */
export const parseQuantity = (text: string, unit: keyof typeof UNITS): number | undefined => {
  const match = /^(\d+(?:[.,]\d+)?|[.,]\d+)\s*(.*)$/u.exec(text.trim())
  if (!match) return undefined
  const [, digits = '', suffix = ''] = match
  // Try the suffix as a plain unit first, then as a prefix followed by a unit.
  const factor = UNITS[unit].test(suffix)
    ? 1
    : UNITS[unit].test(suffix.slice(1).trim())
      ? FACTORS[suffix.slice(0, 1)]
      : undefined
  return factor === undefined ? undefined : Number((Number(digits.replace(',', '.')) * factor).toPrecision(12))
}

const range = ({ min, max }: { readonly min: number; readonly max: number }, unit: string) =>
  `from ${formatQuantity(min, unit)} to ${formatQuantity(max, unit)}`

/** Examples of what to type. They use only characters found on every keyboard, so "ohm" rather than Ω. */
export const TYPING_EXAMPLES: Record<PartKind['kind'], string> = {
  battery: '9 V or 1.5',
  resistor: '220 ohm or 4.7k',
  lamp: '12 V, 6 W',
  switch: 'open or closed',
}

const HINTS: Record<PartKind['kind'], string> = {
  battery: `Enter a voltage ${range(LIMITS.volts, 'V')}, such as ${TYPING_EXAMPLES.battery}.`,
  resistor: `Enter a resistance ${range(LIMITS.ohms, 'ohm')}, such as ${TYPING_EXAMPLES.resistor}.`,
  lamp: `Enter the rated voltage and power, such as ${TYPING_EXAMPLES.lamp}.`,
  switch: `Enter ${TYPING_EXAMPLES.switch}.`,
}

const read = (kind: PartKind['kind'], text: string): PartKind | undefined => {
  switch (kind) {
    case 'battery': {
      const volts = parseQuantity(text, 'V')
      return volts === undefined ? undefined : { kind, volts }
    }
    case 'resistor': {
      const ohms = parseQuantity(text, 'Ω')
      return ohms === undefined ? undefined : { kind, ohms }
    }
    case 'lamp': {
      const [, voltsText, wattsText] = /^(.*?v(?:olts?)?)[\s,;/]+(.*)$/i.exec(text.trim()) ?? []
      const volts = parseQuantity(voltsText ?? '', 'V')
      const watts = parseQuantity(wattsText ?? '', 'W')
      return volts === undefined || watts === undefined ? undefined : { kind, ratedVolts: volts, ratedWatts: watts }
    }
    case 'switch': {
      const state = text.trim().toLowerCase()
      return state === 'open' || state === 'closed' ? { kind, closed: state === 'closed' } : undefined
    }
  }
}

/** Reads what the user typed for a part. On failure, returns a message that says what to enter. */
export const parseValue = (kind: PartKind['kind'], text: string): Result<PartKind, string> => {
  const value = read(kind, text)
  return value && hasValidValue(value) ? succeed(value) : fail(HINTS[kind])
}

/** True if the text means the value the part already has, allowing for rounding in its label. */
export const isUnchanged = (part: PartKind, text: string): boolean => text.trim() === describeValue(part)
