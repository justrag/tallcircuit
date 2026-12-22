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

/** The newest circuit the AI has drawn. */
const lastCircuit = (messages: readonly AssistantMessage[]): { readonly id: string; readonly circuit: Circuit } | undefined =>
  messages
    .flatMap(({ parts }) => parts)
    .flatMap((part) =>
      part.type === 'tool-create_circuit' && part.state === 'output-available' && part.output.ok
        ? [{ id: part.toolCallId, circuit: part.output.value }]
        : [],
    )
    .at(-1)

type Options = {
  readonly transport: ChatTransport<AssistantMessage>
  /** Lays out and shows a circuit. */
  readonly onCircuit: (circuit: Circuit) => Promise<void>
  /** A description to send straight away. */
  readonly initial?: string | undefined
}

export const useDescribe = ({ transport, onCircuit, initial }: Options) => {
  const { messages, status, error, sendMessage, stop, setMessages, clearError } = useChat<AssistantMessage>({ transport })
  const [drawing, setDrawing] = useState<'no' | 'yes' | 'failed'>('no')
  const drawnId = useRef<string>(undefined)
  const isWaiting = status === 'submitted' || status === 'streaming'
  const drawn = lastCircuit(messages)

  useEffect(() => {
    if (!drawn || drawn.id === drawnId.current) return
    drawnId.current = drawn.id
    setDrawing('yes')
    onCircuit(drawn.circuit).then(
      () => { setDrawing('no') },
      (cause: unknown) => {
        console.error('Circuit layout failed', cause)
        setDrawing('failed')
      },
    )
  }, [drawn, onCircuit])

  const send = (text: string) => {
    clearError()
    setDrawing('no')
    void sendMessage({ text })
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
      ?? (drawing === 'failed' ? 'The circuit could not be drawn. Try again.' : gaveUp ? 'The AI could not make a valid circuit from this. Try describing it in another way.' : undefined),
    send,
    stop: () => { void stop() },
    reset: () => {
      clearError()
      setMessages([])
    },
  } as const
}
