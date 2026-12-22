import { expect, test } from 'vitest'
import { formatQuantity } from './format'

test.each([
  [4700, 'Ω', '4.7 kΩ'],
  [220, 'Ω', '220 Ω'],
  [0.03879, 'A', '38.79 mA'],
  [999.99, 'Ω', '1 kΩ'],
  [-0.0155172, 'A', '-15.52 mA'],
  [0, 'A', '0 A'],
])('formats %d %s as %s', (value, unit, expected) => {
  expect(formatQuantity(value, unit)).toBe(expected)
})
