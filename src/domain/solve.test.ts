import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { circuitFrom, type Circuit, type Component } from './circuit'
import { describeProblem } from './problems'
import { glowOf, solve, type Solution } from './solve'
import { anyCircuit, battery, lamp, resistor, toggle } from '#/testing/circuits'

const solved = (circuit: Circuit): Solution => {
  const result = solve(circuit)
  if (!result.ok) throw new Error(result.error.map(describeProblem).join(' '))
  return result.value
}
const solvedParts = (parts: readonly Component[]) => solved(circuitFrom(parts))
const problemsIn = (parts: readonly Component[]) => {
  const result = solve(circuitFrom(parts))
  return result.ok ? [] : result.error
}
const partIn = (solution: Solution, id: string) => {
  const found = solution.parts.get(id)
  if (!found) throw new Error(`No result for ${id}`)
  return found
}

/** Compares to the four significant digits used in the specification. */
const expectPart = (solution: Solution, id: string, volts: number, milliamps: number) => {
  const result = partIn(solution, id)
  expect(result.volts).toBeCloseTo(volts, 3)
  expect(result.amps * 1000).toBeCloseTo(milliamps, 2)
}

describe('worked examples from the specification', () => {
  test('2.1 series and parallel', () => {
    const solution = solvedParts([
      battery('V1', 9, 'p', 'n'), resistor('R1', 100, 'p', 'm'),
      resistor('R2', 220, 'm', 'n'), resistor('R3', 330, 'm', 'n'),
    ])
    expectPart(solution, 'R1', 3.8793, 38.793)
    expectPart(solution, 'R2', 5.1207, 23.276)
    expectPart(solution, 'R3', 5.1207, 15.517)
    expect(partIn(solution, 'V1').watts).toBeCloseTo(-0.34914, 5)
    expect(solution.totalResistance).toBeCloseTo(232, 9)
  })

  test.each([
    { closed: true, r1: { volts: 5.1724, mA: 51.724 }, r2: { volts: 6.8276, mA: 31.034 }, r3: { volts: 6.8276, mA: 20.69 }, watts: 0.62069 },
    { closed: false, r1: { volts: 3.75, mA: 37.5 }, r2: { volts: 8.25, mA: 37.5 }, r3: { volts: 0, mA: 0 }, watts: 0.45 },
  ])('2.2 switched branch, closed: $closed', ({ closed, r1, r2, r3, watts }) => {
    const solution = solvedParts([
      battery('V1', 12, 'p', 'n'), resistor('R1', 100, 'p', 'm'), resistor('R2', 220, 'm', 'n'),
      toggle('S1', closed, 'm', 's'), resistor('R3', 330, 's', 'n'),
    ])
    expectPart(solution, 'R1', r1.volts, r1.mA)
    expectPart(solution, 'R2', r2.volts, r2.mA)
    expectPart(solution, 'R3', r3.volts, r3.mA)
    expect(partIn(solution, 'V1').watts).toBeCloseTo(-watts, 5)
  })

  test('2.3 bridge', () => {
    const solution = solvedParts([
      battery('V1', 10, 'p', 'n'), resistor('R1', 100, 'p', 'a'), resistor('R2', 200, 'p', 'b'),
      resistor('R3', 300, 'a', 'n'), resistor('R4', 100, 'b', 'n'), resistor('R5', 50, 'a', 'b'),
    ])
    expectPart(solution, 'R1', 4.1304, 41.304)
    expectPart(solution, 'R2', 5.2174, 26.087)
    expectPart(solution, 'R3', 5.8696, 19.565)
    expectPart(solution, 'R4', 4.7826, 47.826)
    expectPart(solution, 'R5', 1.087, 21.739)
  })

  test.each([
    { closed: false, glow1: 0.25, glow2: 0.25, amps: 0.25 },
    { closed: true, glow1: 1, glow2: 0, amps: 0.5 },
  ])('2.4 bypass switch, closed: $closed', ({ closed, glow1, glow2, amps }) => {
    const [l1, l2] = [lamp('L1', 12, 6, 'p', 'm'), lamp('L2', 12, 6, 'm', 'n')]
    const solution = solvedParts([battery('V1', 12, 'p', 'n'), l1, l2, toggle('S1', closed, 'm', 'n')])
    expect(glowOf(l1, partIn(solution, 'L1'))).toBeCloseTo(glow1, 9)
    expect(glowOf(l2, partIn(solution, 'L2'))).toBeCloseTo(glow2, 9)
    expect(partIn(solution, 'V1').amps).toBeCloseTo(-amps, 9)
  })
})

describe('circuits without a valid answer', () => {
  test('battery joined to itself', () => {
    expect(problemsIn([battery('V1', 9, 'p', 'p')])).toEqual([{ kind: 'short-circuit', parts: ['V1'] }])
  })
  test('battery shorted by a closed switch', () => {
    expect(problemsIn([battery('V1', 9, 'p', 'n'), toggle('S1', true, 'p', 'n')])).toEqual([
      { kind: 'short-circuit', parts: ['S1', 'V1'] },
    ])
  })
  test('two batteries in series, shorted', () => {
    expect(problemsIn([battery('V1', 9, 'p', 'q'), battery('V2', 9, 'q', 'p')])).toEqual([
      { kind: 'short-circuit', parts: ['V2', 'V1'] },
    ])
  })
  test('parallel batteries of different voltages', () => {
    expect(problemsIn([battery('V1', 9, 'p', 'n'), battery('V2', 12, 'p', 'n')])).toEqual([
      { kind: 'conflicting-batteries', parts: ['V2', 'V1'] },
    ])
  })
  test('parallel batteries of equal voltage', () => {
    expect(problemsIn([battery('V1', 9, 'p', 'n'), battery('V2', 9, 'p', 'n')])).toEqual([
      { kind: 'undetermined-current', parts: ['V2', 'V1'] },
    ])
  })
  test('parallel closed switches', () => {
    expect(problemsIn([
      battery('V1', 9, 'p', 'n'), toggle('S1', true, 'p', 'm'), toggle('S2', true, 'p', 'm'), resistor('R1', 10, 'm', 'n'),
    ])).toEqual([{ kind: 'undetermined-current', parts: ['S2', 'S1'] }])
  })
  test.each([0, -5, NaN, Infinity, 1e9])('resistance of %d', (ohms) => {
    expect(problemsIn([resistor('R1', ohms, 'p', 'n')])).toEqual([{ kind: 'value-out-of-range', part: 'R1' }])
  })
  test('line break in a name', () => {
    expect(problemsIn([resistor('R1\n.shell', 10, 'p', 'n')])[0]?.kind).toBe('invalid-name')
  })
  test('messages name the parts', () => {
    expect(describeProblem({ kind: 'short-circuit', parts: ['S1', 'V1'] })).toBe(
      'S1 and V1 form a short circuit, with nothing to limit the current.',
    )
  })
})

describe('unusual but solvable circuits', () => {
  test('nothing at all', () => {
    expect(solvedParts([]).notices).toEqual([{ kind: 'no-battery' }])
  })
  test('no battery', () => {
    expect(partIn(solvedParts([resistor('R1', 10, 'p', 'n'), resistor('R2', 10, 'p', 'n')]), 'R1')).toEqual({ volts: 0, amps: 0, watts: 0 })
  })
  test('loose end', () => {
    const solution = solvedParts([battery('V1', 9, 'p', 'n'), resistor('R1', 10, 'p', 'n'), resistor('R2', 10, 'p', 'x')])
    expect(partIn(solution, 'R2').amps).toBe(0)
    expect(solution.notices).toEqual([{ kind: 'loose-end', part: 'R2' }])
  })
  test('open switch in the only path', () => {
    const solution = solvedParts([battery('V1', 9, 'p', 'n'), toggle('S1', false, 'p', 'm'), resistor('R1', 10, 'm', 'n')])
    expect(partIn(solution, 'S1')).toEqual({ volts: 9, amps: 0, watts: 0 })
    expect(solution.totalResistance).toBe('open circuit')
  })
  test('open switch between separate groups', () => {
    const solution = solvedParts([
      battery('V1', 9, 'p', 'n'), resistor('R1', 10, 'p', 'n'), toggle('S1', false, 'n', 'x'),
      battery('V2', 5, 'x', 'y'), resistor('R2', 10, 'x', 'y'),
    ])
    expect(partIn(solution, 'S1').volts).toBeUndefined()
    expect(partIn(solution, 'R2').amps).toBeCloseTo(0.5, 9)
  })
  test('battery being charged uses power', () => {
    const solution = solvedParts([battery('V1', 12, 'p', 'n'), resistor('R1', 10, 'p', 'm'), battery('V2', 9, 'm', 'n')])
    expect(partIn(solution, 'V2').watts).toBeCloseTo(2.7, 9)
    expect(solution.totalResistance).toBeUndefined()
  })
  test('switch joined to itself', () => {
    expect(partIn(solvedParts([battery('V1', 9, 'p', 'n'), resistor('R1', 9, 'p', 'n'), toggle('S1', true, 'p', 'p')]), 'S1').amps).toBe(0)
  })
  test('balanced bridge has exactly no current in the middle', () => {
    const solution = solvedParts([
      battery('V1', 10, 'p', 'n'), resistor('R1', 100, 'p', 'a'), resistor('R2', 330, 'p', 'b'),
      resistor('R3', 100, 'a', 'n'), resistor('R4', 330, 'b', 'n'), resistor('R5', 0.1, 'a', 'b'),
    ])
    expect(partIn(solution, 'R5').amps).toBe(0)
  })
})

describe('random circuits', () => {
  test('are solved, or refused for a reason the user can act on', async () => {
    await fc.assert(
      fc.property(anyCircuit, (circuit) => {
        const result = solve(circuit)
        if (!result.ok) {
          expect(result.error.map(({ kind }) => kind)).not.toContain('internal')
          return
        }
        ;[...result.value.parts.values()].forEach(({ volts = 0, amps, watts }) => {
          expect([volts, amps, watts].every(Number.isFinite)).toBe(true)
        })
      }),
      { numRuns: 5000 },
    )
  })

  test('almost equal batteries working against each other are not mistaken for a fault', async () => {
    const opposed = (volts: number, difference: number, ohms: number) =>
      circuitFrom([
        battery('V1', volts, 'p', 's'), battery('V2', volts * (1 + difference), 't', 's'),
        resistor('R1', ohms, 'p', 'u'), resistor('R2', ohms, 'u', 't'),
      ])
    expect(solve(opposed(1, 9.2155e-12, 1)).ok).toBe(true)
    const exponent = (min: number, max: number) => fc.double({ min, max, noNaN: true }).map((power) => 10 ** power)
    await fc.assert(
      fc.property(exponent(-2, 2.9), exponent(-16, -3), exponent(-0.9, 7.9), (volts, difference, ohms) => {
        expect(solve(opposed(volts, difference, ohms)).ok).toBe(true)
      }),
      { numRuns: 3000 },
    )
  })

  test('swapping a resistor’s ends reverses its current and changes nothing else', async () => {
    await fc.assert(
      fc.property(anyCircuit, (circuit) => {
        const flipped: Circuit = {
          ...circuit,
          components: circuit.components.map((part) =>
            part.kind === 'resistor' ? { ...part, terminals: { a: part.terminals.b, b: part.terminals.a } } : part,
          ),
        }
        const [before, after] = [solve(circuit), solve(flipped)]
        expect(after.ok).toBe(before.ok)
        if (!before.ok || !after.ok) return
        const scale = Math.max(...[...before.value.parts.values()].map(({ amps }) => Math.abs(amps)), 0)
        circuit.components.forEach(({ id, kind }) => {
          const sign = kind === 'resistor' ? -1 : 1
          const difference = partIn(after.value, id).amps - sign * partIn(before.value, id).amps
          expect(Math.abs(difference)).toBeLessThanOrEqual(1e-6 * scale)
        })
      }),
    )
  })
})
