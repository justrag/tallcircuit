import { useEffect, useId, useRef, useState } from 'react'
import { CHAT_LIMITS } from '#/application/chat'

const WORDS = {
  description: { label: 'Describe your circuit', button: 'Draw it', example: 'A 9 V battery, a 100 ohm resistor, then 220 ohm and 330 ohm in parallel' },
  // An example would be confusing when answering a question.
  answer: { label: 'Your answer', button: 'Send', example: undefined },
  change: { label: 'Ask for a change', button: 'Suggest changes', example: 'Put a switch next to R1 and make the battery 12 V' },
} as const

type Props = {
  readonly purpose: keyof typeof WORDS
  readonly isBusy?: boolean
  readonly onSend: (text: string) => void
  readonly onStop?: () => void
}

/** Where the user describes a circuit. Enter sends; Shift and Enter start a new line. */
export const DescribeForm = ({ purpose, isBusy = false, onSend, onStop }: Props) => {
  const { label, button, example } = WORDS[purpose]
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
          placeholder={example}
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
          : <button key="send" type="submit" className="primary" disabled={!canSend}>{button}</button>}
      </div>
      <p id={`${id}-hint`} className="describe-hint">
        For resistance, type “ohm” or “k”: 220 ohm, 4.7k. {purpose === 'change' ? 'Your messages and the circuit are' : 'Your message is'} sent to Anthropic’s AI.
      </p>
    </form>
  )
}
