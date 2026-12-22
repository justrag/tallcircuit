import './review.css'
import type { ChangeText } from '#/domain/describeChange'
import { MarkIcon } from '../canvas/MarkIcon'

const KIND = { New: 'new', Removed: 'removed', Changed: 'changed', Rewired: 'changed' } as const

/** One change in words, such as “V1 Changed: 9 V → 12 V”. */
export const ChangeItem = ({ text: { name, label, details } }: { readonly text: ChangeText }) => (
  <div className="change" data-mark={KIND[label]}>
    <p><strong>{name}</strong> <span className="change-label"><MarkIcon kind={KIND[label]} />{label}</span></p>
    {details.map((detail) => <p key={detail}>{detail}</p>)}
  </div>
)
