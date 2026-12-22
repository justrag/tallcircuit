import { describe, expect, test } from 'vitest'
import { describeValue } from './format'
import { parseQuantity, parseValue, TYPING_EXAMPLES } from './parse'

test.each([
  ['4.7k', 4700], ['4,7 kΩ', 4700], ['220', 220], ['220 ohm', 220], ['220ohms', 220], ['4.7 kohm', 4700], ['1 Mohm', 1e6], ['1 \u2126', 1], ['2M', 2e6], ['500m', 0.5], ['.5', 0.5], ['47 R', 47],
])('reads %s as %d ohms', (text, ohms) => {
  expect(parseQuantity(text, 'Ω')).toBe(ohms)
})

test.each(['', 'abc', '-5', '1.2.3', '5 V', '5 x', '1e3', 'NaN', '5kk'])('does not read "%s" as a resistance', (text) => {
  expect(parseQuantity(text, 'Ω')).toBeUndefined()
})

describe('parseValue', () => {
  test.each(['12 V, 6 W', '12V 6W', '12 volts / 6 watts', '12,0 V; 6,0 W'])('reads the lamp "%s"', (text) => {
    expect(parseValue('lamp', text)).toEqual({ ok: true, value: { kind: 'lamp', ratedVolts: 12, ratedWatts: 6 } })
  })
  test.each([['resistor', '0'], ['resistor', '200M'], ['battery', '2 kV'], ['lamp', '12 V']] as const)('refuses a %s of %s', (kind, text) => {
    expect(parseValue(kind, text).ok).toBe(false)
  })
  test('every typing example works and needs no special characters', () => {
    expect(Object.values(TYPING_EXAMPLES).join('')).toMatch(/^[\x20-\x7e]+$/)
    ;(['battery', 'resistor', 'lamp', 'switch'] as const).forEach((kind) => {
      TYPING_EXAMPLES[kind].split(' or ').forEach((text) => { expect(parseValue(kind, text).ok, text).toBe(true) })
    })
  })
  test('says what to enter', () => {
    expect(parseValue('resistor', 'big')).toEqual({ ok: false, error: 'Enter a resistance from 100 mohm to 100 Mohm, such as 220 ohm or 4.7k.' })
  })
  test.each([{ kind: 'battery', volts: 1.5 }, { kind: 'resistor', ohms: 4700 }, { kind: 'lamp', ratedVolts: 6, ratedWatts: 0.3 }, { kind: 'switch', closed: true }] as const)(
    'reads back its own label for a $kind', (part) => {
      expect(parseValue(part.kind, describeValue(part))).toEqual({ ok: true, value: part })
    })
})
