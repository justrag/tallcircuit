import { spawnSync } from 'node:child_process'
import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { circuitFrom, type Circuit } from './circuit'
import { examples } from './examples'
import { solve } from './solve'
import { spiceNames, toSpice } from './spice'
import { anyCircuit, battery, resistor, toggle } from '#/testing/circuits'

test('writes one line per part', () => {
  const circuit = circuitFrom([
    battery('Main', 9, 'p', 'n'), resistor('R1', 100, 'p', 'm'), toggle('S1', true, 'm', 'n'), toggle('S2', false, 'p', 'n'),
  ])
  expect(toSpice(circuit)).toBe(
    ['TallCircuit', 'V1 n1 0 9 ; Main (battery)', 'R1 n1 n3 100 ; R1 (resistor)', 'V2 n3 0 0 ; S1 (switch)', '.op', '.end', ''].join('\n'),
  )
})

test('a hostile name cannot add a line', () => {
  const lines = (name: string) => toSpice(circuitFrom([resistor(name, 1, 'p', 'n')])).split('\n').length
  expect(lines('R1\n.control\nshell ls\r\u2028')).toBe(lines('R1'))
})

const hasNgspice = spawnSync('ngspice', ['--version']).status === 0

/** Asks ngspice for the voltage across, or current through, every exported part. */
const askNgspice = (circuit: Circuit): ReadonlyMap<string, number> => {
  const { elements } = spiceNames(circuit)
  const measure = (element: string) =>
    element.startsWith('V') ? `print i(${element})` : `print @${element.toLowerCase()}[i]`
  const commands = ['.control', 'set numdgt=15', 'op', ...[...elements.values()].map(measure), '.endc', '.end']
  const { stdout } = spawnSync('ngspice', ['-b'], {
    input: toSpice(circuit).replace('.op\n.end', commands.join('\n')),
    encoding: 'utf8',
  })
  const printed = new Map(
    [...stdout.matchAll(/^(?:i\((\w+)\)|@(\w+)\[i\]) = (\S+)/gm)].map(([, source, other, value]) => [
      (source ?? other ?? '').toUpperCase(), Number(value),
    ]),
  )
  return new Map([...elements].map(([id, element]) => [id, printed.get(element) ?? NaN]))
}

const expectAgreement = (circuit: Circuit) => {
  const result = solve(circuit)
  if (!result.ok) throw new Error('Expected a solvable circuit')
  const reference = askNgspice(circuit)
  const scale = Math.max(...[...result.value.parts.values()].map(({ amps }) => Math.abs(amps)))
  reference.forEach((amps, id) => {
    const ours = result.value.parts.get(id)?.amps ?? NaN
    expect(Math.abs(ours - amps), `${id}: ours ${ours}, ngspice ${amps}\n${toSpice(circuit)}`).toBeLessThanOrEqual(1e-6 * scale + 1e-11)
  })
}

// Skipped where ngspice is missing, except in CI, where it must be installed.
describe.skipIf(!hasNgspice && !process.env['CI'])('agrees with ngspice', () => {
  test.each(examples)('on "$title"', ({ circuit }) => {
    expectAgreement(circuit)
  })

  test('on 200 random circuits', async () => {
    const carriesCurrent = (circuit: Circuit) => {
      const result = solve(circuit)
      return result.ok && [...result.value.parts.values()].filter(({ amps }) => amps !== 0).length >= 3
    }
    // Generate a fixed number and then filter, so a broken solver fails here instead of looping forever.
    const candidates = await fc.sample(anyCircuit, { numRuns: 3000, seed: 2026 })
    const circuits = candidates.filter(carriesCurrent).slice(0, 200)
    expect(circuits).toHaveLength(200)
    circuits.forEach(expectAgreement)
  }, 60_000)
})
