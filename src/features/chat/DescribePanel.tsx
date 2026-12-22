import './chat.css'
import type { ChatMessage } from '#/application/chat'
import { DescribeForm } from './DescribeForm'

type Props = {
  readonly messages: readonly ChatMessage[]
  readonly status: 'idle' | 'thinking' | 'drawing'
  readonly error: string | undefined
  /** False once there is a circuit. Changing one in words is a separate feature. */
  readonly canDescribe: boolean
  readonly onSend: (text: string) => void
  readonly onStop: () => void
  readonly onClose: () => void
}

const STATUS = { idle: undefined, thinking: 'Reading your description…', drawing: 'Drawing the circuit…' } as const

export const DescribePanel = ({ messages, status, error, canDescribe, onSend, onStop, onClose }: Props) => {
  const isBusy = status !== 'idle'
  const last = messages.at(-1)
  // With a circuit on the canvas, only the closing remark is still useful.
  const shown = canDescribe || isBusy ? messages : last?.role === 'assistant' ? [last] : []
  const isEmpty = shown.length === 0 && error === undefined
  if (!canDescribe && !isBusy && isEmpty) return null
  return (
    <section className="describe" aria-label="Describe a circuit">
      <div className="describe-messages" aria-live="polite">
        {shown.map(({ role, text }, index) => (
          <p key={index} data-role={role}><span className="visually-hidden">{role === 'user' ? 'You: ' : 'AI: '}</span>{text}</p>
        ))}
        {STATUS[status] !== undefined && <p className="describe-status">{STATUS[status]}</p>}
        {error !== undefined && <p className="describe-error" role="alert">{error}</p>}
      </div>
      {canDescribe || isBusy
        ? <DescribeForm label={messages.length > 0 ? 'Your answer' : 'Describe your circuit'} isAnswer={messages.length > 0} isBusy={isBusy} onSend={onSend} onStop={onStop} />
        : <button type="button" onClick={onClose}>Close</button>}
    </section>
  )
}
