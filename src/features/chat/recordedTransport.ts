import type { ChatTransport, InferUIMessageChunk } from 'ai'
import { createCircuit } from '#/application/createCircuit'
import { proposeChanges } from '#/application/proposeChanges'
import { nextStep, type RecordedStep, type Recording } from '#/application/recordings'
import type { Circuit } from '#/domain/circuit'
import type { AssistantMessage } from '#/server/chat'
import { toChatMessages } from './useDescribe'

type Chunk = InferUIMessageChunk<AssistantMessage>

/** The same messages the server sends for a live answer. Only the words of the AI are recorded: our own code runs again. */
const chunksOf = ({ call, text }: RecordedStep, circuit: Circuit | undefined): readonly Chunk[] => {
  const id = crypto.randomUUID()
  const tool: readonly Chunk[] = circuit
    ? [
        { type: 'tool-input-available', toolCallId: id, toolName: 'propose_changes', input: call },
        { type: 'tool-output-available', toolCallId: id, output: proposeChanges(circuit, call) },
      ]
    : [
        { type: 'tool-input-available', toolCallId: id, toolName: 'create_circuit', input: call },
        { type: 'tool-output-available', toolCallId: id, output: createCircuit(call) },
      ]
  return [
    { type: 'start' }, ...tool,
    { type: 'text-start', id: 'text' },
    ...text.split(/(?<= )/).map((delta): Chunk => ({ type: 'text-delta', id: 'text', delta })),
    { type: 'text-end', id: 'text' }, { type: 'finish' },
  ]
}

const pauseBefore = ({ type }: Chunk) => (type === 'start' ? 500 : type === 'text-delta' ? 20 : 0)

/** Sends the pieces one after another, so the answer appears as a live one does. */
const play = (chunks: readonly Chunk[], signal: AbortSignal | undefined) => {
  const remaining = chunks.values()
  return new ReadableStream<Chunk>({
    pull: async (controller) => {
      const { value } = remaining.next()
      if (value) await new Promise((resolve) => { setTimeout(resolve, pauseBefore(value)) })
      if (!value || signal?.aborted) controller.close()
      else controller.enqueue(value)
    },
  })
}

/** Answers the recorded questions from the recording, and everything else with `live`. */
export const withRecording = (live: ChatTransport<AssistantMessage>, recording: Recording): ChatTransport<AssistantMessage> => ({
  reconnectToStream: (options) => live.reconnectToStream(options),
  sendMessages: (options) => {
    const { circuit } = (options.body ?? {}) as { readonly circuit?: Circuit | undefined }
    const step = nextStep(recording, circuit)
    const question = toChatMessages(options.messages).at(-1)?.text
    return step && step.prompt === question ? Promise.resolve(play(chunksOf(step, circuit), options.abortSignal)) : live.sendMessages(options)
  },
})
