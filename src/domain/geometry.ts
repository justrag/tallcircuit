export type Point = { readonly x: number; readonly y: number }
export type Box = Point & { readonly width: number; readonly height: number }
export type Segment = readonly [Point, Point]

export const segmentsOf = (path: readonly Point[]): readonly Segment[] =>
  path.slice(1).map((point, index) => [path[index] ?? point, point] as const)

const between = (value: number, p: number, q: number) =>
  value >= Math.min(p, q) && value <= Math.max(p, q)

export const samePoint = (p: Point, q: Point) => p.x === q.x && p.y === q.y

/** Directions in which a horizontal or vertical segment leaves a point lying on it. */
const directionsFrom = (point: Point, [p, q]: Segment): readonly string[] => {
  const onSegment = between(point.x, p.x, q.x) && between(point.y, p.y, q.y)
  if (!onSegment) return []
  return [p, q]
    .filter((end) => !samePoint(end, point))
    .map((end) => `${Math.sign(end.x - point.x)},${Math.sign(end.y - point.y)}`)
}

/** Points where three or more wires of one net meet, which a schematic marks with a dot. */
export const findJunctions = (paths: readonly (readonly Point[])[]): readonly Point[] => {
  const segments = paths.flatMap(segmentsOf)
  const corners = [...new Map(paths.flat().map((point) => [`${point.x},${point.y}`, point])).values()]
  return corners.filter(
    (point) => new Set(segments.flatMap((segment) => directionsFrom(point, segment))).size >= 3,
  )
}

export const withMargin = ({ x, y, width, height }: Box, margin: number): Box => ({
  x: x - margin,
  y: y - margin,
  width: width + 2 * margin,
  height: height + 2 * margin,
})

/** True if the inside of two boxes overlap. Touching edges do not count. */
export const boxesOverlap = (p: Box, q: Box): boolean =>
  p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height

/** True if a segment passes through the inside of a box. Running along its edge does not count. */
export const crossesBox = ([p, q]: Segment, box: Box): boolean =>
  Math.max(p.x, q.x) > box.x &&
  Math.min(p.x, q.x) < box.x + box.width &&
  Math.max(p.y, q.y) > box.y &&
  Math.min(p.y, q.y) < box.y + box.height

export type Meeting = 'none' | 'cross' | 'touch' | 'overlap'

/** How two horizontal or vertical segments meet. A clean crossing has no end on the other wire. */
export const meetingOf = ([a, b]: Segment, [c, d]: Segment): Meeting => {
  const x = Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x)) - Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x))
  const y = Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y)) - Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y))
  if (x < 0 || y < 0) return 'none'
  if (x > 0 || y > 0) return 'overlap'
  const point = { x: Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x)), y: Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y)) }
  return [a, b, c, d].some((end) => samePoint(end, point)) ? 'touch' : 'cross'
}

/** Removes repeated points and points in the middle of a straight line. */
export const simplify = (points: readonly Point[]): readonly Point[] =>
  points.reduce<readonly Point[]>((kept, point) => {
    const [before, last] = [kept.at(-2), kept.at(-1)]
    if (last && samePoint(last, point)) return kept
    const straight =
      before && last && ((before.x === last.x && last.x === point.x) || (before.y === last.y && last.y === point.y))
    return [...(straight ? kept.slice(0, -1) : kept), point]
  }, [])

export const toSvgPath = (points: readonly Point[]): string =>
  points.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join(' ')
