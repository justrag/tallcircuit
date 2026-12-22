import { expect, test } from 'vitest'
import { crossesBox, segmentsOf } from './geometry'
import { boundsOf } from './labels'
import { junctionsOf, labelBox, placedTerminals, type CircuitDocument } from './document'
import { documentFrom, rotateParts } from './edit'
import { examples } from './examples'

const bridge = examples.find(({ id }) => id === 'bridge')

/** The bridge as laid out automatically, before R5 is turned. */
const uprightBridge = (): CircuitDocument => {
  if (!bridge) throw new Error('No bridge example')
  return documentFrom(bridge.circuit, {
    V1: { x: 0, y: 396, rotation: 0 }, R1: { x: 204, y: 60, rotation: 0 }, R2: { x: 372, y: 216, rotation: 0 },
    R3: { x: 156, y: 384, rotation: 0 }, R4: { x: 372, y: 384, rotation: 0 }, R5: { x: 204, y: 216, rotation: 0 },
  })
}

test('a wire does not run through the label of the part it starts from', () => {
  const turned = rotateParts(uprightBridge(), ['R5'])
  const part = turned.placement.parts['R5']
  if (!part) throw new Error('R5 is not placed')
  const own = Object.values(turned.placement.wires).flat().filter(({ from }) => from.componentId === 'R5')
  expect(own).toHaveLength(2)
  own.forEach(({ points }) => {
    expect(segmentsOf(points).some((segment) => crossesBox(segment, labelBox(part)))).toBe(false)
  })
})

test('every net with three or more terminals has a dot, even where wires join at a terminal', () => {
  const documents = [uprightBridge(), rotateParts(uprightBridge(), ['R5'])]
  documents.forEach((document) => {
    const dots = junctionsOf(document)
    const wired = document.circuit.nets.filter(({ id }) => placedTerminals(document, id).length >= 3)
    wired.forEach(({ id }) => {
      const segments = (document.placement.wires[id] ?? []).flatMap(({ points }) => segmentsOf(points))
      const onNet = dots.filter((dot) => segments.some((segment) => crossesBox(segment, { x: dot.x - 1, y: dot.y - 1, width: 2, height: 2 })))
      expect(onNet.length, id).toBeGreaterThan(0)
    })
  })
})

test('the drawn area includes labels', () => {
  const document = uprightBridge()
  const bounds = boundsOf(document)
  const right = document.placement.parts['R2']
  if (!bounds || !right) throw new Error('Nothing is drawn')
  const label = labelBox(right)
  expect(bounds.x + bounds.width).toBe(label.x + label.width)
})
