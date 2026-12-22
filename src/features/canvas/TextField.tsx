import { useId, useState } from 'react'
import type { Result } from '#/domain/result'

type Props<Value> = {
  readonly label: string
  /** The current value as text. */
  readonly text: string
  readonly parse: (text: string) => Result<Value, string>
  readonly onChange: (value: Value) => void
  /** Called when editing ends, whether or not anything changed. */
  readonly onDone?: () => void
  readonly autoFocus?: boolean
}

/** A text box that applies its value on Enter or when left, and restores the old one on Escape. */
export const TextField = <Value,>({ label, text, parse, onChange, onDone, autoFocus = false }: Props<Value>) => {
  const [draft, setDraft] = useState<string>()
  const [error, setError] = useState<string>()
  const errorId = useId()

  const close = () => {
    setDraft(undefined)
    setError(undefined)
    onDone?.()
  }
  const apply = () => {
    if (draft === undefined || draft.trim() === text) {
      close()
      return
    }
    const result = parse(draft)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onChange(result.value)
    close()
  }

  return (
    <span className="text-field">
      <input
        // Used only when the user has just asked to edit this value.
        autoFocus={autoFocus}
        className="nodrag nopan"
        type="text"
        aria-label={label}
        aria-invalid={error !== undefined}
        aria-describedby={error === undefined ? undefined : errorId}
        autoComplete="off"
        spellCheck={false}
        value={draft ?? text}
        onChange={(event) => { setDraft(event.target.value) }}
        onFocus={(event) => { event.target.select() }}
        onBlur={apply}
        onKeyDown={(event) => {
          if (event.key === 'Enter') apply()
          if (event.key === 'Escape') close()
        }}
      />
      {error !== undefined && <span className="text-field-error" id={errorId} role="alert">{error}</span>}
    </span>
  )
}
