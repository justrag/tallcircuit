import type { ComponentId } from './circuit'
import { defaultSide, labelBox, symbolBox, type CircuitDocument, type LabelSide, type PlacedPart } from './document'
import { describeValue } from './format'
import { boxesOverlap, crossesBox, segmentsOf, type Box } from './geometry'

export type LabelSides = Readonly<Record<ComponentId, LabelSide>>

/** How bad it is to cover something. Without a reason to move, a label stays on its usual side. */
const COST = { symbol: 100, label: 20, wire: 5, otherSide: 1 } as const
const OPPOSITE = { right: 'left', left: 'right', above: 'below', below: 'above' } as const
const CHARACTER_WIDTH = 7
/** Results such as "148.4 mA" or "25% glow" can be added later without moving the label. */
const SHORTEST = 9
const PASSES = 3

/**
 * Chooses the side of each part for its label, so that labels stay clear of each other, of parts and of wires
 * where that is possible. It is worked out from the drawing each time and never stored.
 */
export const labelSides = ({ circuit, placement }: CircuitDocument): LabelSides => {
  const placed = circuit.components.flatMap((component) => {
    const part = placement.parts[component.id]
    const longest = Math.max(SHORTEST, component.name.length, describeValue(component).length)
    return part ? [{ id: component.id, part, symbol: symbolBox(part), textWidth: longest * CHARACTER_WIDTH }] : []
  })
  const segments = Object.values(placement.wires).flatMap((branches) => branches.flatMap(({ points }) => segmentsOf(points)))
  const usual: LabelSides = Object.fromEntries(placed.map(({ id, part }) => [id, defaultSide(part)]))
  const boxOf = ({ part, textWidth }: { readonly part: PlacedPart; readonly textWidth: number }, side: LabelSide | undefined): Box =>
    labelBox(part, side, textWidth)

  // Labels above and below swap first: that is easier to read than a label to the left.
  const order = [...placed.filter(({ id }) => usual[id] === 'below'), ...placed.filter(({ id }) => usual[id] !== 'below')]
  const improve = (sides: LabelSides): LabelSides =>
    order.reduce<LabelSides>((chosen, item) => {
      const others = placed.filter(({ id }) => id !== item.id)
      const labels = others.map((other) => boxOf(other, chosen[other.id]))
      const costOf = (side: LabelSide) => {
        const box = boxOf(item, side)
        return (
          COST.symbol * others.filter(({ symbol }) => boxesOverlap(symbol, box)).length +
          COST.label * labels.filter((label) => boxesOverlap(label, box)).length +
          COST.wire * segments.filter((segment) => crossesBox(segment, box)).length +
          (side === usual[item.id] ? 0 : COST.otherSide)
        )
      }
      const first = defaultSide(item.part)
      const best = costOf(OPPOSITE[first]) < costOf(first) ? OPPOSITE[first] : first
      return chosen[item.id] === best ? chosen : { ...chosen, [item.id]: best }
    }, sides)
  // A pass that changes nothing gives back the same object. Another one would change nothing either.
  const settle = (sides: LabelSides, passes: number): LabelSides => {
    const next = improve(sides)
    return next === sides || passes === 1 ? next : settle(next, passes - 1)
  }
  return settle(usual, PASSES)
}

/** The area covered by parts, labels and wires. Undefined if nothing is drawn. */
export const boundsOf = (document: CircuitDocument): Box | undefined => {
  const { parts, wires } = document.placement
  const placed = Object.entries(parts)
  if (placed.length === 0) return undefined
  const sides = labelSides(document)
  const boxes = placed.flatMap(([id, part]) => [symbolBox(part), labelBox(part, sides[id])])
  const points = Object.values(wires).flatMap((branches) => branches.flatMap((branch) => branch.points))
  const xs = [...boxes.flatMap(({ x, width }) => [x, x + width]), ...points.map(({ x }) => x)]
  const ys = [...boxes.flatMap(({ y, height }) => [y, y + height]), ...points.map(({ y }) => y)]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}
