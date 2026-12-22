import type { PartKind } from '#/domain/circuit'
import { PartSymbol } from '../canvas/PartSymbol'

const parts: readonly { readonly label: string; readonly part: PartKind }[] = [
  { label: 'Battery', part: { kind: 'battery', volts: 9 } },
  { label: 'Resistor', part: { kind: 'resistor', ohms: 100 } },
  { label: 'Lamp', part: { kind: 'lamp', ratedVolts: 12, ratedWatts: 6 } },
  { label: 'Switch', part: { kind: 'switch', closed: false } },
]

export const Palette = ({ onAdd, isDisabled = false }: { readonly onAdd: (kind: PartKind['kind']) => void; readonly isDisabled?: boolean }) => (
  <div className="palette" role="group" aria-label="Add a part">
    {parts.map(({ label, part }) => (
      <button key={part.kind} type="button" disabled={isDisabled} onClick={() => { onAdd(part.kind) }} aria-label={`Add ${label.toLowerCase()}`}>
        <PartSymbol part={part} />
        <span>{label}</span>
      </button>
    ))}
  </div>
)
