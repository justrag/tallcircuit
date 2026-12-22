import type { PartKind } from '#/domain/circuit'
import type { Rotation } from '#/domain/document'

/** Symbols follow IEC 60617. Each is drawn upright around (0, 0), with terminals at y = −36 and y = 36. */
const drawings = {
  battery: () => (
    <>
      <path d="M0 -36V-5M0 5V36M-16 -5H16" />
      <path d="M-9 5H9" strokeWidth={5} />
      <path d="M12 -17H20M16 -21V-13" strokeWidth={1.5} />
    </>
  ),
  resistor: () => (
    <>
      <path d="M0 -36V-20M0 20V36" />
      <rect x={-8} y={-20} width={16} height={40} />
    </>
  ),
  lamp: (_: PartKind, glow: number) => (
    <>
      <path d="M0 -36V-16M0 16V36" />
      <circle className="lamp-light" r={16} style={{ opacity: glow }} />
      <circle r={16} />
      <path d="M-11.3 -11.3L11.3 11.3M11.3 -11.3L-11.3 11.3" />
    </>
  ),
  switch: (part: PartKind) => (
    <>
      <path d="M0 -36V-18M0 18V36" />
      <path className="switch-lever" d="M0 18V-18" data-open={part.kind === 'switch' && !part.closed} />
      <circle className="symbol-contact" cy={-18} r={3} />
      <circle className="symbol-contact" cy={18} r={3} />
    </>
  ),
} satisfies Record<PartKind['kind'], (part: PartKind, glow: number) => React.ReactNode>

type Props = {
  readonly part: PartKind
  readonly rotation?: Rotation
  /** How brightly a lamp is lit, from 0 to 1. */
  readonly glow?: number
  /** Which way current flows through the part, if any. */
  readonly current?: 'a-to-b' | 'b-to-a' | undefined
}

export const PartSymbol = ({ part, rotation = 0, glow = 0, current }: Props) => {
  const [width, height] = rotation % 180 === 0 ? [48, 72] : [72, 48]
  return (
    <svg className="symbol" width={width} height={height} viewBox={`${-width / 2} ${-height / 2} ${width} ${height}`} aria-hidden="true">
      <g transform={`rotate(${rotation})`}>
        {drawings[part.kind](part, glow)}
        {current && <path className="current-arrow" d={current === 'a-to-b' ? 'M-5 25H5L0 33Z' : 'M-5 -25H5L0 -33Z'} />}
      </g>
    </svg>
  )
}
