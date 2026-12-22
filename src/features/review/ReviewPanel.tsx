import './review.css'
import { useEffect, useId, useRef } from 'react'
import { sharesName } from '#/domain/changes'
import type { Review } from '#/domain/review'
import { ChangeItem } from './ChangeItem'

type Props = {
  readonly review: Review
  readonly onToggle: (index: number) => void
  readonly onAccept: () => void
  readonly onCancel: () => void
}

/** Lists the suggested changes. The list comes from the circuits themselves, not from what the AI says about them. */
export const ReviewPanel = ({ review: { decisions, rejected }, onToggle, onAccept, onCancel }: Props) => {
  const id = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  // The text box that had the focus is gone, and this is what comes next.
  useEffect(() => { heading.current?.focus() }, [])
  const chosen = decisions.length - rejected.size
  return (
    <section className="review" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} ref={heading} tabIndex={-1}>Suggested changes</h2>
      <p>Your circuit has not changed yet. Clear the box next to anything you do not want.</p>
      <ul>
        {decisions.map(({ changes, texts }, index) => {
          const names = [...new Set(texts.map(({ name }) => name))]
          return (
            <li key={changes.map((change) => change.id).join()} data-rejected={rejected.has(index)}>
              <input
                type="checkbox" checked={!rejected.has(index)} onChange={() => { onToggle(index) }}
                aria-label={`Accept changes to ${names.join(', ')}`} aria-describedby={`${id}-${index}`}
              />
              <div id={`${id}-${index}`}>
                {texts.map((text, line) => <ChangeItem key={line} text={text} />)}
                {texts.length > 1 && <p className="review-note">These go together. With only some of them, {sharesName(changes) ? 'two parts could have the same name' : 'a wire would lead nowhere'}.</p>}
              </div>
            </li>
          )
        })}
      </ul>
      <div className="review-actions">
        <button type="button" className="primary" onClick={onAccept} disabled={chosen === 0}>
          {chosen === decisions.length ? 'Accept' : `Accept ${chosen} of ${decisions.length}`}
        </button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </section>
  )
}
