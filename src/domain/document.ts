import { terminalsOnNet, type Circuit, type ComponentId, type NetId, type Terminal, type TerminalName } from './circuit'
import { findJunctions, type Box, type Point } from './geometry'

/** Everything on the canvas sits on a grid of this many pixels. */
export const GRID = 12

export type Rotation = 0 | 90 | 180 | 270

/** The centre of a part, and how far it is turned clockwise. At 0, terminal a is at the top. */
export type PlacedPart = Point & { readonly rotation: Rotation }

/**
 * A wire from one terminal to the rest of its net.
 * A net with two terminals has one branch. A larger net has a branch for each terminal.
 */
export type Branch = { readonly from: Terminal; readonly points: readonly Point[] }

export type Placement = {
  readonly parts: Readonly<Record<ComponentId, PlacedPart>>
  readonly wires: Readonly<Record<NetId, readonly Branch[]>>
}

/** What the user edits: the circuit, and where it is drawn. */
export type CircuitDocument = { readonly circuit: Circuit; readonly placement: Placement }

export const emptyDocument: CircuitDocument = {
  circuit: { schemaVersion: 1, components: [], nets: [] },
  placement: { parts: {}, wires: {} },
}

const SYMBOL = { width: 48, height: 72 } as const
const LABEL = { width: 84, height: 60 } as const

const isUpright = ({ rotation }: PlacedPart) => rotation === 0 || rotation === 180

export const symbolSize = (part: PlacedPart) =>
  isUpright(part) ? SYMBOL : { width: SYMBOL.height, height: SYMBOL.width }

export const symbolBox = (part: PlacedPart): Box => {
  const { width, height } = symbolSize(part)
  return { x: part.x - width / 2, y: part.y - height / 2, width, height }
}

/** The label is to the right of an upright part, and below one lying on its side. */
export const labelBox = (part: PlacedPart): Box =>
  isUpright(part)
    ? { x: part.x + SYMBOL.width / 2, y: part.y - LABEL.height / 2, ...LABEL }
    : { x: part.x - LABEL.width / 2, y: part.y + SYMBOL.width / 2, ...LABEL }

/** Unit step pointing away from the part at a terminal. */
export const outwards = ({ rotation }: PlacedPart, terminal: TerminalName): Point => {
  const quarterTurns = (rotation / 90 + (terminal === 'a' ? 0 : 2)) % 4
  return [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }][quarterTurns] ?? { x: 0, y: -1 }
}

export const terminalPoint = (part: PlacedPart, terminal: TerminalName): Point => {
  const direction = outwards(part, terminal)
  return { x: part.x + (direction.x * SYMBOL.height) / 2, y: part.y + (direction.y * SYMBOL.height) / 2 }
}

export type PlacedTerminal = Terminal & { readonly point: Point; readonly out: Point }

export const placedTerminals = ({ circuit, placement }: CircuitDocument, netId: NetId): readonly PlacedTerminal[] =>
  terminalsOnNet(circuit, netId).flatMap((terminal) => {
    const part = placement.parts[terminal.componentId]
    return part
      ? [{ ...terminal, point: terminalPoint(part, terminal.terminal), out: outwards(part, terminal.terminal) }]
      : []
  })

/** Where to draw dots. The short lead inside each part counts as a wire, so a join right at a terminal gets one too. */
export const junctionsOf = (document: CircuitDocument): readonly Point[] =>
  Object.entries(document.placement.wires).flatMap(([netId, branches]) =>
    findJunctions([
      ...branches.map(({ points }) => points),
      ...placedTerminals(document, netId).map(({ point, out }) => [point, { x: point.x - out.x, y: point.y - out.y }]),
    ]),
  )

/** The area covered by parts, labels and wires. Undefined if nothing is drawn. */
export const boundsOf = ({ placement }: CircuitDocument): Box | undefined => {
  const parts = Object.values(placement.parts)
  if (parts.length === 0) return undefined
  const boxes = parts.flatMap((part) => [symbolBox(part), labelBox(part)])
  const points = Object.values(placement.wires).flatMap((branches) => branches.flatMap((branch) => branch.points))
  const xs = [...boxes.flatMap(({ x, width }) => [x, x + width]), ...points.map(({ x }) => x)]
  const ys = [...boxes.flatMap(({ y, height }) => [y, y + height]), ...points.map(({ y }) => y)]
  const [left, top] = [Math.min(...xs), Math.min(...ys)]
  return { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top }
}

export const snap = (value: number): number => Math.round(value / GRID) * GRID
