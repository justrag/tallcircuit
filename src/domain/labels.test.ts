import { expect, test } from 'vitest'
import { crowded } from '#/testing/crowded'
import { exampleDocument } from '#/testing/documents'
import { labelBox, symbolBox } from './document'
import { boxesOverlap } from './geometry'
import { labelSides } from './labels'

test('a label moves to the other side when its usual place is taken', () => {
  const sides = labelSides(crowded)
  expect(sides).toMatchObject({ V1: 'right', L1: 'right', R3: 'above', R4: 'below' })
  const parts = Object.entries(crowded.placement.parts)
  const labels = parts.map(([id, part]) => labelBox(part, sides[id]))
  labels.forEach((label, index) => {
    expect(labels.slice(index + 1).some((other) => boxesOverlap(label, other))).toBe(false)
    expect(parts.some(([, part]) => boxesOverlap(label, symbolBox(part)))).toBe(false)
  })
})

test.each(['bridge', 'bypass', 'series-parallel'] as const)('labels in %s stay in their usual places', (id) => {
  expect(Object.values(labelSides(exampleDocument(id))).filter((side) => side === 'left' || side === 'above')).toEqual([])
})
