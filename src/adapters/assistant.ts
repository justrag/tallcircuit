import { isStepCount, streamText, tool, type InferUITools, type LanguageModel, type UIMessage } from 'ai'
import { CHAT_LIMITS, type ChatMessage } from '#/application/chat'
import { CREATE_CIRCUIT_DESCRIPTION, createCircuit, createCircuitInput, INSTRUCTIONS } from '#/application/createCircuit'

const tools = {
  create_circuit: tool({
    description: CREATE_CIRCUIT_DESCRIPTION,
    inputSchema: createCircuitInput,
    execute: (input) => createCircuit(input),
    // The model needs only the outcome. Sending the whole circuit back would cost tokens for nothing.
    toModelOutput: ({ output }) =>
      output.ok
        ? { type: 'text', value: 'The circuit is on the canvas.' }
        : { type: 'error-text', value: `The circuit was not drawn. Correct these problems and call the tool again:\n${output.error.join('\n')}` },
  }),
}

/** A chat message as the browser sees it, including tool results. */
export type AssistantMessage = UIMessage<never, never, InferUITools<typeof tools>>

export const askAssistant = (model: LanguageModel, messages: readonly ChatMessage[], abortSignal?: AbortSignal) =>
  streamText({
    model,
    instructions: INSTRUCTIONS,
    messages: messages.map(({ role, text }) => ({ role, content: text })),
    tools,
    // Ends after the closing sentence, or when the model has used up its attempts.
    stopWhen: isStepCount(CHAT_LIMITS.steps),
    maxOutputTokens: CHAT_LIMITS.outputTokens,
    ...(abortSignal ? { abortSignal } : {}),
    onError: ({ error }) => { console.error('The AI request failed', error) },
  })
