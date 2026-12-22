import { expect, test } from 'vitest'
import { circuitFromDescription, type DescribedPart } from './describe'

const battery = (name: string, a: string, b: string, volts = 9): DescribedPart => ({ kind: 'battery', name, volts, a, b, assumed: false })
const resistor = (name: string, a: string, b: string, ohms = 100): DescribedPart => ({ kind: 'resistor', name, ohms, a, b, assumed: true })

test('joins parts that name the same point, whatever its case', () => {
  const result = circuitFromDescription([battery('V1', 'Top', 'gnd'), resistor('R1', 'top ', 'GND')])
  expect(result).toEqual({
    ok: true,
    value: {
      schemaVersion: 1,
      nets: [{ id: 'net-1' }, { id: 'net-2' }],
      components: [
        { id: 'part-1', name: 'V1', kind: 'battery', volts: 9, terminals: { a: 'net-1', b: 'net-2' } },
        { id: 'part-2', name: 'R1', kind: 'resistor', ohms: 100, terminals: { a: 'net-1', b: 'net-2' }, assumed: true },
      ],
    },
  })
})

test.each([
  ['no parts', [], /no parts/],
  ['a loose end', [battery('V1', 'p', 'n'), resistor('R1', 'p', 'nowhere')], /Only R1 is connected to the point "nowhere"/],
  ['a repeated name', [battery('V1', 'p', 'n'), resistor('V1', 'p', 'n')], /More than one part is called V1/],
  ['an impossible value', [battery('V1', 'p', 'n'), resistor('R1', 'p', 'n', -5)], /value of R1/],
  ['a name with a line break', [battery('V1', 'p', 'n'), resistor('R1\n.end', 'p', 'n')], /part name/],
])('explains %s so that the model can correct it', (_, parts, message) => {
  const result = circuitFromDescription(parts)
  expect(result.ok ? '' : result.error.join('\n')).toMatch(message)
})
