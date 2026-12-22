import { useEffect, useId, useRef, useState } from 'react'
import { CHAT_LIMITS } from '#/application/chat'

type Props = {
  readonly label: string
  /** True when answering a question, where an example circuit would be confusing. */
  readonly isAnswer?: boolean
  readonly isBusy?: boolean
  readonly onSend: (text: string) => void
  readonly onStop?: () => void
}

/** Where the user describes a circuit. Enter sends; Shift and Enter start a new line. */
export const DescribeForm = ({ label, isAnswer = false, isBusy = false, onSend, onStop }: Props) => {
  const [text, setText] = useState('')
  const id = useId()
  const box = useRef<HTMLTextAreaElement>(null)
  // Picks up what was typed before the page finished loading.
  useEffect(() => { setText(box.current?.value ?? '') }, [])
  const canSend = text.trim() !== '' && !isBusy
  const send = () => {
    if (!canSend) return
    onSend(text.trim())
    setText('')
  }
  return (
    <form className="describe-form" onSubmit={(event) => { event.preventDefault(); send() }}>
      <label htmlFor={id}>{label}</label>
      <div>
        <textarea
          ref={box} id={id} rows={2} value={text} maxLength={CHAT_LIMITS.messageLength}
          aria-describedby={`${id}-hint`}
          placeholder={isAnswer ? undefined : 'A 9 V battery, a 100 ohm resistor, then 220 ohm and 330 ohm in parallel'}
          onChange={(event) => { setText(event.target.value) }}
          onKeyDown={(event) => {
            // While composing, Enter picks a suggestion from the keyboard.
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
            event.preventDefault()
            send()
          }}
        />
        {isBusy && onStop
          ? <button key="stop" type="button" onClick={onStop}>Stop</button>
          : <button key="send" type="submit" className="primary" disabled={!canSend}>{isAnswer ? 'Send' : 'Draw it'}</button>}
      </div>
      <p id={`${id}-hint`} className="describe-hint">For resistance, type “ohm” or “k”: 220 ohm, 4.7k.</p>
    </form>
  )
}
