import type { Mark } from '#/domain/review'

const PATHS = { new: 'M6 1v10M1 6h10', removed: 'M1 6h10', changed: 'M1.5 10.5l.5-2.5 6.5-6.5 2 2L4 10z' } as const

/** A plus, a minus or a pencil, so that changes do not depend on colour alone. */
export const MarkIcon = ({ kind }: { readonly kind: Mark['kind'] }) => (
  <svg className="mark-icon" data-kind={kind} viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d={PATHS[kind]} /></svg>
)
