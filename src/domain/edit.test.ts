import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { terminalsOnNet, type Terminal } from './circuit'
import { emptyDocument, GRID, labelBox, symbolBox, type CircuitDocument } from './document'
import { addPart, connect, disconnect, moveParts, removeParts, renamePart, rotateParts, setValue } from './edit'
import { boxesOverlap, crossesBox, segmentsOf } from './geometry'
import { solve } from './solve'
import { countWiresThroughParts, expectConnected, expectPartsApart } from '#/testing/drawing'

const centre = { x: 0, y: 0 }
const add = (document: CircuitDocument, ...kinds: Parameters<typeof addPart>[1][]) =>
  kinds.reduce((current, kind) => addPart(current, kind, centre).document, document)

/** Finds a terminal by part name, such as "R1.a". */
const at = (document: CircuitDocument, name: string): Terminal => {
  const [part, terminal] = name.split('.')
  const component = document.circuit.components.find((candidate) => candidate.name === part)
  if (!component) throw new Error(`No part ${name}`)
  return { componentId: component.id, terminal: terminal === 'b' ? 'b' : 'a' }
}
const wire = (document: CircuitDocument, ...pairs: [string, string][]) =>
  pairs.reduce((current, [from, to]) => connect(current, at(current, from), at(current, to)), document)

/** Worked example 2.1, built the way a user would. */
const buildExample = () => {
  const parts = add(emptyDocument, 'battery', 'resistor', 'resistor', 'resistor')
  const valued = setValue(setValue(parts, at(parts, 'R2.a').componentId, { kind: 'resistor', ohms: 220 }), at(parts, 'R3.a').componentId, { kind: 'resistor', ohms: 330 })
  return wire(valued, ['V1.a', 'R1.a'], ['R1.b', 'R2.a'], ['R2.a', 'R3.a'], ['R2.b', 'R3.b'], ['R3.b', 'V1.b'])
}

test('a circuit built by hand solves correctly', () => {
  const result = solve(buildExample().circuit)
  expect(result.ok && result.value.totalResistance).toBeCloseTo(232, 9)
})

describe('adding parts', () => {
  test('gives each a name, an ID and a free place', () => {
    const document = add(emptyDocument, 'resistor', 'lamp', 'resistor', 'battery', 'switch')
    expect(document.circuit.components.map(({ name }) => name)).toEqual(['R1', 'L1', 'R2', 'V1', 'S1'])
    expectPartsApart(document)
  })
  test('does not reuse the ID of a renamed part', () => {
    const one = addPart(emptyDocument, 'resistor', centre)
    const two = addPart(renamePart(one.document, one.id, 'Load'), 'resistor', centre)
    expect(two.id).not.toBe(one.id)
    expect(two.document.circuit.components.map(({ name }) => name)).toEqual(['Load', 'R1'])
  })
})

describe('wiring', () => {
  test('disconnecting undoes connecting', () => {
    const parts = add(emptyDocument, 'battery', 'resistor')
    const joined = wire(parts, ['V1.a', 'R1.a'])
    expect(joined.circuit.nets).toHaveLength(3)
    const apart = disconnect(joined, at(joined, 'R1.a'))
    expect(apart.circuit.nets).toHaveLength(4)
    expect(apart.placement.wires).toEqual({})
  })
  test('disconnecting one of three leaves the other two joined', () => {
    const document = buildExample()
    const cut = disconnect(document, at(document, 'R3.a'))
    const r2 = cut.circuit.components.find(({ name }) => name === 'R2')
    expect(terminalsOnNet(cut.circuit, r2?.terminals.a ?? '')).toHaveLength(2)
    expectConnected(cut)
  })
  test('connecting terminals that are already joined changes nothing', () => {
    const document = buildExample()
    expect(wire(document, ['R1.b', 'R3.a'])).toBe(document)
  })
  test('removing a part removes its wires and unused nets', () => {
    const document = buildExample()
    const left = removeParts(document, document.circuit.components.map(({ id }) => id).slice(1))
    expect(left.circuit.nets).toHaveLength(2)
    expect(left.placement.wires).toEqual({})
  })
})

test('moving and rotating keep the circuit itself, so results stay valid', () => {
  const document = buildExample()
  const id = at(document, 'R1.a').componentId
  const changed = rotateParts(moveParts(document, new Map([[id, { x: 301, y: -200 }]])), [id])
  expect(changed.circuit).toBe(document.circuit)
  expect(changed.placement.parts[id]).toEqual({ x: 300, y: -204, rotation: 90 })
  expectConnected(changed)
})

test('editing a value confirms an assumed one', () => {
  const document = add(emptyDocument, 'resistor')
  const id = at(document, 'R1.a').componentId
  const assumed = { ...document, circuit: { ...document.circuit, components: document.circuit.components.map((part) => ({ ...part, assumed: true })) } }
  expect(setValue(assumed, id, { kind: 'resistor', ohms: 5 }).circuit.components[0]).not.toHaveProperty('assumed')
})

type Edit = (document: CircuitDocument) => CircuitDocument
const pick = <Item,>(items: readonly Item[], index: number): Item | undefined => items[index % items.length]
const terminals = (document: CircuitDocument) => document.circuit.components.flatMap(({ id }): Terminal[] => [{ componentId: id, terminal: 'a' }, { componentId: id, terminal: 'b' }])
const index = fc.nat(50)
const spot = fc.record({ x: fc.integer({ min: -400, max: 400 }), y: fc.integer({ min: -400, max: 400 }) })
const withPart = (document: CircuitDocument, n: number, edit: (id: string) => CircuitDocument) => {
  const part = pick(document.circuit.components, n)
  return part ? edit(part.id) : document
}
const anyEdit: fc.Arbitrary<Edit> = fc.oneof(
  fc.tuple(fc.constantFrom('battery', 'resistor', 'lamp', 'switch'), spot).map(([kind, near]): Edit => (d) => addPart(d, kind, near).document),
  fc.tuple(index, index).map(([m, n]): Edit => (d) => {
    const [from, to] = [pick(terminals(d), m), pick(terminals(d), n)]
    return from && to ? connect(d, from, to) : d
  }),
  index.map((n): Edit => (d) => { const from = pick(terminals(d), n); return from ? disconnect(d, from) : d }),
  index.map((n): Edit => (d) => withPart(d, n, (id) => removeParts(d, [id]))),
  index.map((n): Edit => (d) => withPart(d, n, (id) => rotateParts(d, [id]))),
  fc.tuple(index, spot).map(([n, to]): Edit => (d) => withPart(d, n, (id) => moveParts(d, new Map([[id, to]])))),
)

test('any sequence of edits leaves a consistent, fully drawn circuit', async () => {
  await fc.assert(
    fc.property(fc.array(anyEdit, { minLength: 5, maxLength: 25 }), (edits) => {
      // Starts wired, because edits remove parts as often as they add them.
      const document = edits.reduce((current, edit) => edit(current), buildExample())
      const { components, nets } = document.circuit
      expect(new Set(components.flatMap((part) => Object.values(part.terminals)))).toEqual(new Set(nets.map(({ id }) => id)))
      expect(Object.keys(document.placement.parts).sort()).toEqual(components.map(({ id }) => id).sort())
      expectConnected(document)
    }),
    { numRuns: 400 },
  )
}, 30_000)

test('a new part appears clear of every part, label and wire, wherever it is added', async () => {
  const before = buildExample()
  const others = Object.values(before.placement.parts).flatMap((part) => [symbolBox(part), labelBox(part)])
  await fc.assert(
    fc.property(spot, (near) => {
      const { document, id } = addPart(before, 'resistor', near)
      const part = document.placement.parts[id]
      if (!part) throw new Error('The new part is not placed')
      const wires = Object.values(document.placement.wires).flat().flatMap(({ points }) => segmentsOf(points))
      ;[symbolBox(part), labelBox(part)].forEach(({ x, y, width, height }) => {
        const around = { x: x - GRID, y: y - GRID, width: width + 2 * GRID, height: height + 2 * GRID }
        expect(others.filter((box) => boxesOverlap(box, around))).toEqual([])
        expect(wires.filter((segment) => crossesBox(segment, around))).toEqual([])
      })
      expect(document.placement.wires).toEqual(before.placement.wires)
    }),
    { numRuns: 300 },
  )
})

test('the router almost always avoids parts when they are spread out', async () => {
  const layouts = await fc.sample(fc.array(fc.tuple(index, index), { minLength: 6, maxLength: 9 }), { numRuns: 200, seed: 7 })
  const counts = layouts.map((pairs) => {
    const parts = add(emptyDocument, 'battery', 'resistor', 'resistor', 'lamp', 'switch', 'resistor', 'lamp')
    return countWiresThroughParts(
      pairs.reduce((d, [m, n]) => {
        const [from, to] = [pick(terminals(d), m), pick(terminals(d), n)]
        return from && to ? connect(d, from, to) : d
      }, parts),
    )
  })
  expect(counts.filter((count) => count === 0).length / counts.length).toBeGreaterThan(0.95)
}, 30_000)
