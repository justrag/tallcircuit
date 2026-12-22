import type { PartKind } from '#/domain/circuit'

/** Symbols follow IEC 60617 and share a 48 × 72 box with terminals at (24, 0) and (24, 72). */
const drawings = {
  battery: () => (
    <>
      <path d="M24 0V31M24 41V72" />
      <path d="M8 31H40" />
      <path d="M15 41H33" strokeWidth={5} />
      <path d="M36 19H44M40 15V23" strokeWidth={1.5} />
    </>
  ),
  resistor: () => (
    <>
      <path d="M24 0V16M24 56V72" />
      <rect x={16} y={16} width={16} height={40} />
    </>
  ),
  lamp: () => (
    <>
      <path d="M24 0V20M24 52V72" />
      <circle cx={24} cy={36} r={16} />
      <path d="M12.7 24.7L35.3 47.3M35.3 24.7L12.7 47.3" />
    </>
  ),
  switch: (part: PartKind) => (
    <>
      <path d="M24 0V18M24 54V72" />
      <path d={part.kind === 'switch' && part.closed ? 'M24 54V18' : 'M24 54L8 22'} />
      <circle className="symbol-contact" cx={24} cy={18} r={3} />
      <circle className="symbol-contact" cx={24} cy={54} r={3} />
    </>
  ),
} satisfies Record<PartKind['kind'], (part: PartKind) => React.ReactNode>

export const PartSymbol = ({ part, flipped }: { part: PartKind; flipped: boolean }) => (
  <svg className="symbol" width={48} height={72} viewBox="0 0 48 72" aria-hidden="true">
    <g transform={flipped ? 'rotate(180 24 36)' : undefined}>{drawings[part.kind](part)}</g>
  </svg>
)
