export type Point = { readonly x: number; readonly y: number }
export type Box = Point & { readonly width: number; readonly height: number }
export type Segment = readonly [Point, Point]

export const segmentsOf = (path: readonly Point[]): readonly Segment[] =>
  path.slice(1).map((point, index) => [path[index] ?? point, point] as const)

const between = (value: number, p: number, q: number) =>
  value >= Math.min(p, q) && value <= Math.max(p, q)

const samePoint = (p: Point, q: Point) => p.x === q.x && p.y === q.y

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

export const toSvgPath = (points: readonly Point[]): string =>
  points.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join(' ')
