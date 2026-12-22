import ELK from 'elkjs/lib/elk.bundled.js'
import { describe, expect, test } from 'vitest'
import { examples } from '#/domain/examples'
import { terminalsOnNet } from '#/domain/circuit'
import { segmentsOf, type Box, type Segment } from './geometry'
import { layoutCircuit, PART, type CircuitLayout } from './layout'

const elk = new ELK()
const runElk = (graph: Parameters<typeof elk.layout>[0]) => elk.layout(graph)

const boxesOf = (layout: CircuitLayout): readonly Box[] =>
  layout.parts.map(({ x, y }) => ({ x, y, width: PART.width, height: PART.height }))

const overlaps = (p: Box, q: Box) =>
  p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height

const crosses = ([p, q]: Segment, box: Box) =>
  Math.max(p.x, q.x) > box.x &&
  Math.min(p.x, q.x) < box.x + box.width &&
  Math.max(p.y, q.y) > box.y &&
  Math.min(p.y, q.y) < box.y + box.height

/** Two parallel segments drawn on top of each other. */
const coincide = ([a, b]: Segment, [c, d]: Segment) => {
  const shared = (p1: number, p2: number, q1: number, q2: number) =>
    Math.min(Math.max(p1, p2), Math.max(q1, q2)) - Math.max(Math.min(p1, p2), Math.min(q1, q2))
  return (
    (a.x === b.x && c.x === d.x && a.x === c.x && shared(a.y, b.y, c.y, d.y) > 0) ||
    (a.y === b.y && c.y === d.y && a.y === c.y && shared(a.x, b.x, c.x, d.x) > 0)
  )
}

describe.each(examples)('layout of "$title"', ({ circuit }) => {
  test('parts do not overlap', async () => {
    const boxes = boxesOf(await layoutCircuit(runElk, circuit))
    boxes.forEach((box, index) =>
      boxes.slice(index + 1).forEach((other) => expect(overlaps(box, other)).toBe(false)),
    )
  })

  test('wires are horizontal or vertical and never pass through a part', async () => {
    const layout = await layoutCircuit(runElk, circuit)
    const boxes = boxesOf(layout)
    layout.wires.flatMap(({ points }) => segmentsOf(points)).forEach((segment) => {
      const [p, q] = segment
      expect(p.x === q.x || p.y === q.y).toBe(true)
      boxes.forEach((box) => expect(crosses(segment, box)).toBe(false))
    })
  })

  test('wires of different nets are never drawn on top of each other', async () => {
    const { wires } = await layoutCircuit(runElk, circuit)
    wires.forEach((wire, index) =>
      wires.slice(index + 1).filter(({ netId }) => netId !== wire.netId).forEach((other) =>
        segmentsOf(wire.points).forEach((s) =>
          segmentsOf(other.points).forEach((t) => expect(coincide(s, t)).toBe(false)),
        ),
      ),
    )
  })

  test('every terminal is reached by a wire of its own net', async () => {
    const layout = await layoutCircuit(runElk, circuit)
    circuit.nets.forEach(({ id }) => {
      const ends = layout.wires
        .filter(({ netId }) => netId === id)
        .flatMap(({ points }) => [points[0], points.at(-1)])
      terminalsOnNet(circuit, id).forEach(({ componentId, terminal }) => {
        const part = layout.parts.find(({ component }) => component.id === componentId)
        if (!part) throw new Error(`No layout for ${componentId}`)
        const position = {
          x: part.x + PART.terminalX,
          y: part.y + (part.top === terminal ? 0 : PART.height),
        }
        expect(ends).toContainEqual(position)
      })
    })
  })
})
