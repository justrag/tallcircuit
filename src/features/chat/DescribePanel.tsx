import './chat.css'
import type { ChatMessage } from '#/application/chat'
import { RECORDED_FROM } from '#/application/recordings'
import { DescribeForm } from './DescribeForm'

type Props = {
  readonly messages: readonly ChatMessage[]
  readonly status: 'idle' | 'thinking' | 'drawing'
  readonly error: string | undefined
  /** True if there is a circuit to change. Otherwise a new one is described. */
  readonly hasCircuit: boolean
  /** True while the user decides about changes. Asking for more has to wait. */
  readonly isReviewing: boolean
  /** Set when answers are played from a recording. `next` is the question that can be played now. */
  readonly recording?: { readonly next: string | undefined; readonly onPlay: (question: string) => void } | undefined
  readonly onSend: (text: string) => void
  readonly onStop: () => void
}

const Message = ({ role, text }: ChatMessage) => (
  <p data-role={role}><span className="visually-hidden">{role === 'user' ? 'You: ' : 'AI: '}</span>{text}</p>
)

export const DescribePanel = ({ messages, status, error, hasCircuit, isReviewing, recording, onSend, onStop }: Props) => {
  const isBusy = status !== 'idle'
  // With a circuit on the canvas, the last question and answer are enough. The rest can be opened.
  const lastQuestion = messages.findLastIndex(({ role }) => role === 'user')
  const split = hasCircuit ? Math.max(lastQuestion, 0) : 0
  const [earlier, recent] = [messages.slice(0, split), messages.slice(split)]
  const purpose = hasCircuit ? 'change' : messages.length > 0 ? 'answer' : 'description'
  const waiting = status === 'drawing' ? 'Drawing the circuit…' : hasCircuit ? 'Working out the changes…' : 'Reading your description…'
  return (
    <section className="describe" aria-label={hasCircuit ? 'Change the circuit in words' : 'Describe a circuit'}>
      {/* Scrolls, so it has to be reachable by keyboard. */}
      <div className="describe-messages" tabIndex={messages.length > 0 ? 0 : undefined} role="group" aria-label="Conversation">
        {earlier.length > 0 && (
          <details>
            <summary>Earlier messages ({earlier.length})</summary>
            {earlier.map((message, index) => <Message key={index} {...message} />)}
          </details>
        )}
        <div aria-live="polite">
          {recent.map((message, index) => <Message key={index} {...message} />)}
          {isBusy && <p className="describe-status">{waiting}</p>}
        </div>
        {error !== undefined && <p className="describe-error" role="alert">{error}</p>}
      </div>
      {recording && !isReviewing && (
        <div className="describe-recording">
          <p><strong>Recorded</strong> from {RECORDED_FROM}. Your own messages get live answers.</p>
          {recording.next !== undefined && !isBusy && (
            <button type="button" onClick={() => { if (recording.next !== undefined) recording.onPlay(recording.next) }}>
              {hasCircuit ? 'Play the next question' : 'Play the recording'}
              <span className="visually-hidden">: {recording.next}</span>
            </button>
          )}
        </div>
      )}
      {!isReviewing && <DescribeForm purpose={purpose} isBusy={isBusy} onSend={onSend} onStop={onStop} />}
    </section>
  )
}
