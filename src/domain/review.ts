import { align, applyChanges, diff, groupChanges, type Change } from './changes'
import { terminalsOnNet, type Circuit, type Component, type ComponentId, type Terminal } from './circuit'
import { describeChange, type ChangeText } from './describeChange'
import { symbolBox, type CircuitDocument, type PlacedPart } from './document'
import { describeValue } from './format'
import { boxesOverlap } from './geometry'
import { placeNewParts, redraw } from './place'

export type Mark = { readonly kind: 'new' | 'changed' | 'removed'; readonly text: string }

/** What to point out on a diagram that shows some changes. */
export type Highlights = {
  readonly marks: ReadonlyMap<ComponentId, Mark>
  /** Ends whose connection is new. */
  readonly rewired: readonly Terminal[]
  /** Parts that are gone, with the places they had. */
  readonly removed: readonly { readonly component: Component; readonly place: PlacedPart }[]
}

/** Changes that can only be accepted together. */
export type Decision = { readonly changes: readonly Change[]; readonly texts: readonly ChangeText[] }

/** Changes suggested for a document. Nothing here alters the document itself. */
export type Review = {
  readonly before: CircuitDocument
  readonly decisions: readonly Decision[]
  /** The decisions, by index, that the user has switched off. */
  readonly rejected: ReadonlySet<number>
  /** The document with the other changes applied. */
  readonly preview: CircuitDocument
  readonly highlights: Highlights
}

const samePlace = (p: PlacedPart, q: PlacedPart) => p.x === q.x && p.y === q.y

const markFor = (changes: readonly Change[]): Mark => {
  const texts = changes.flatMap((change) => {
    if (change.kind === 'rewire') return ['rewired']
    if (change.kind !== 'update') return []
    const { before, after } = change
    const value = describeValue(before)
    return [
      ...(before.name === after.name ? [] : [`was ${before.name}`]),
      ...(value === describeValue(after) ? [] : [`was ${value}`]),
    ]
  })
  return { kind: 'changed', text: texts.join(', ') || 'changed' }
}

/** `idShown` gives the ID a part has in the document shown, if that is not the ID the changes use. */
const highlight = (
  changes: readonly Change[], before: CircuitDocument, shown: CircuitDocument, idShown = (id: ComponentId) => id,
): Highlights => {
  const removed = changes.flatMap((change) => {
    const place = before.placement.parts[change.componentId]
    return change.kind === 'remove' && place ? [{ component: change.component, place }] : []
  })
  const altered = changes.filter(({ kind }) => kind === 'update' || kind === 'rewire')
  const added = changes.filter(({ kind }) => kind === 'add').map(({ componentId }) => idShown(componentId))
  const newMark = (id: ComponentId): Mark => {
    const place = shown.placement.parts[id]
    const replaced = removed.find((old) => place && samePlace(old.place, place))
    return { kind: 'new', text: replaced ? `replaces ${replaced.component.name}` : 'new' }
  }
  const ends = (id: ComponentId, terminals: readonly Terminal['terminal'][]) => terminals.map((terminal) => ({ componentId: idShown(id), terminal }))
  const boxes = Object.values(shown.placement.parts).map(symbolBox)
  return {
    marks: new Map([
      ...altered.map(({ componentId }) => [idShown(componentId), markFor(altered.filter((other) => other.componentId === componentId))] as const),
      ...added.map((id) => [id, newMark(id)] as const),
    ]),
    rewired: changes.flatMap((change) => {
      if (change.kind === 'add') return ends(change.componentId, ['a', 'b'])
      return change.kind === 'rewire' ? ends(change.componentId, (['a', 'b'] as const).filter((end) => change.before[end] !== change.after[end])) : []
    }),
    // A part that something else now covers is only in the list.
    removed: removed.filter(({ place }) => !boxes.some((box) => boxesOverlap(box, symbolBox(place)))),
  }
}

const withRejected = (review: Pick<Review, 'before' | 'decisions'>, rejected: ReadonlySet<number>): Review => {
  const { before, decisions } = review
  const changes = decisions.filter((_, index) => !rejected.has(index)).flatMap((decision) => decision.changes)
  const circuit = applyChanges(before.circuit, changes)
  // Places depend on the choice: a new part can take the place of another only if that one really goes.
  const preview = changes.length === 0 ? before : redraw(before, circuit, placeNewParts(before, circuit))
  return { before, decisions, rejected, preview, highlights: highlight(changes, before, preview) }
}

/** `after` must use the IDs of `before` for the parts and nets they share. */
export const startReview = (before: CircuitDocument, after: Circuit): Review => {
  const decisions = groupChanges(before.circuit, diff(before.circuit, after)).map((changes) => ({
    changes, texts: changes.map((change) => describeChange(change, before.circuit, after)),
  }))
  return withRejected({ before, decisions }, new Set())
}

export const toggleDecision = (review: Review, index: number): Review => {
  const others = [...review.rejected].filter((rejected) => rejected !== index)
  return withRejected(review, new Set(review.rejected.has(index) ? others : [...others, index]))
}

export type Comparison = { readonly texts: readonly ChangeText[]; readonly highlights: Highlights }

/** Compares two saved versions. The newer one is shown as it is, with what changed pointed out. */
export const compareVersions = (before: CircuitDocument, after: CircuitDocument): Comparison => {
  const aligned = align(before.circuit, after.circuit, ({ id }) => before.circuit.components.find((part) => part.id === id))
  const shownIds = new Map([...aligned.ids].map(([shown, id]) => [id, shown]))
  const changes = diff(before.circuit, aligned.circuit)
  return {
    texts: changes.map((change) => describeChange(change, before.circuit, aligned.circuit)),
    highlights: highlight(changes, before, after, (id) => shownIds.get(id) ?? id),
  }
}

/** The ends of a part that nothing else is connected to. */
export const looseEnds = (circuit: Circuit, { terminals }: Component): readonly Terminal['terminal'][] =>
  (['a', 'b'] as const).filter((end) => terminalsOnNet(circuit, terminals[end]).length === 1)
