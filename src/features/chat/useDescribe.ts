import { useChat } from '@ai-sdk/react'
import type { ChatTransport } from 'ai'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { CHAT_LIMITS, type ChatMessage } from '#/application/chat'
import type { Circuit } from '#/domain/circuit'
import type { AssistantMessage } from '#/server/chat'

const textOf = ({ parts }: AssistantMessage) =>
  parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('\n').trim()

/** The parts of the conversation that are words, which is also all that is sent to the server. */
export const toChatMessages = (messages: readonly AssistantMessage[]): readonly ChatMessage[] =>
  messages.flatMap((message): ChatMessage[] => {
    const text = textOf(message).slice(0, CHAT_LIMITS.messageLength)
    return text === '' || message.role === 'system' ? [] : [{ role: message.role, text }]
  })

/** The newest circuit from the AI: a new one, or a changed version of the current one. */
const lastCircuit = (messages: readonly AssistantMessage[]) =>
  messages
    .flatMap(({ parts }) => parts)
    .flatMap((part) =>
      (part.type === 'tool-create_circuit' || part.type === 'tool-propose_changes') && part.state === 'output-available' && part.output.ok
        ? [{ id: part.toolCallId, isProposal: part.type === 'tool-propose_changes', circuit: part.output.value }]
        : [],
    )
    .at(-1)

type Options = {
  readonly transport: ChatTransport<AssistantMessage>
  /** What is on the canvas, for the AI to change. Undefined if there is nothing. */
  readonly circuit: Circuit | undefined
  /** The conversation so far. Read only once, at the start. */
  readonly history: readonly ChatMessage[]
  readonly onHistory: (messages: readonly ChatMessage[]) => void
  /** Lays out and shows a new circuit. */
  readonly onCircuit: (circuit: Circuit) => Promise<void>
  /** Shows a changed version of the current circuit for review. */
  readonly onProposal: (circuit: Circuit) => void
  /** A description to send straight away. */
  readonly initial?: string | undefined
}

export const useDescribe = ({ transport, circuit, history, onHistory, onCircuit, onProposal, initial }: Options) => {
  const [earlier] = useState(() => history.map(({ role, text }, index): AssistantMessage => ({ id: `earlier-${index}`, role, parts: [{ type: 'text', text }] })))
  const { messages, status, error, sendMessage, stop, clearError } = useChat<AssistantMessage>({ transport, messages: earlier })
  const [drawing, setDrawing] = useState<'no' | 'yes' | 'failed'>('no')
  const drawnId = useRef<string>(undefined)
  const isWaiting = status === 'submitted' || status === 'streaming'
  const drawn = lastCircuit(messages)

  useEffect(() => {
    if (!drawn || drawn.id === drawnId.current) return
    drawnId.current = drawn.id
    const draw = async () => {
      setDrawing('yes')
      try {
        await onCircuit(drawn.circuit)
        setDrawing('no')
      } catch (cause) {
        console.error('Circuit layout failed', cause)
        setDrawing('failed')
      }
    }
    if (drawn.isProposal) onProposal(drawn.circuit)
    else void draw()
  }, [drawn, onCircuit, onProposal])

  useEffect(() => { if (!isWaiting) onHistory(toChatMessages(messages)) }, [isWaiting, messages, onHistory])

  const send = (text: string) => {
    clearError()
    setDrawing('no')
    void sendMessage({ text }, { body: { circuit } })
  }
  const sendInitial = useEffectEvent(send)
  useEffect(() => {
    if (initial === undefined) return undefined
    // useChat cancels its request when React's strict mode restarts the component.
    // Waiting a moment means only the start that lasts sends anything.
    const timer = setTimeout(() => { sendInitial(initial) })
    return () => { clearTimeout(timer) }
  }, [initial])

  const last = messages.at(-1)
  const gaveUp = status === 'ready' && last?.role === 'assistant' && textOf(last) === '' && !lastCircuit([last])
  return {
    messages: toChatMessages(messages),
    status: drawing === 'yes' ? 'drawing' : isWaiting ? 'thinking' : 'idle',
    error: error?.message
      ?? (drawing === 'failed' ? 'The circuit could not be drawn. Try again.' : gaveUp ? 'The AI could not turn this into a valid circuit. Try saying it in another way.' : undefined),
    send,
    stop: () => { void stop() },
  } as const
}
