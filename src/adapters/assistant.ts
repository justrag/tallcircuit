import { isStepCount, streamText, tool, type InferUITools, type LanguageModel, type LanguageModelUsage, type UIMessage } from 'ai'
import { CHAT_LIMITS, type ChatMessage } from '#/application/chat'
import { createCircuit, createCircuitInput } from '#/application/createCircuit'
import { CHANGE_INSTRUCTIONS, CREATE_CIRCUIT_DESCRIPTION, CREATE_INSTRUCTIONS, PROPOSE_CHANGES_DESCRIPTION } from '#/application/instructions'
import { describeCircuit, proposeChanges, proposeChangesInput } from '#/application/proposeChanges'
import { circuitFrom, type Circuit } from '#/domain/circuit'
import type { Result } from '#/domain/result'

/** The model needs only the outcome. Sending the whole circuit back would cost tokens for nothing. */
const report = (output: Result<Circuit, readonly string[]>, done: string, failed: string) =>
  output.ok
    ? { type: 'text' as const, value: done }
    : { type: 'error-text' as const, value: `${failed} Correct these problems and call the tool again:\n${output.error.join('\n')}` }

const createTool = tool({
  description: CREATE_CIRCUIT_DESCRIPTION,
  inputSchema: createCircuitInput,
  execute: (input) => createCircuit(input),
  toModelOutput: ({ output }) => report(output, 'The circuit is on the canvas.', 'The circuit was not drawn.'),
})

const proposeTool = (current: Circuit) => tool({
  description: PROPOSE_CHANGES_DESCRIPTION,
  inputSchema: proposeChangesInput,
  execute: (input) => proposeChanges(current, input),
  toModelOutput: ({ output }) => report(output, 'The user now sees the changes. They are not applied until the user accepts them.', 'The changes were not shown.'),
})

type Tools = { readonly create_circuit: typeof createTool; readonly propose_changes: ReturnType<typeof proposeTool> }

/** A chat message as the browser sees it, including tool results. */
export type AssistantMessage = UIMessage<never, never, InferUITools<Tools>>

export type Question = {
  readonly messages: readonly ChatMessage[]
  /** What is on the canvas. Without it, the model draws a new circuit. */
  readonly circuit?: Circuit | undefined
}

type Options = {
  readonly abortSignal?: AbortSignal
  /** Called once at the end, however the request ends. */
  readonly onDone?: (used: { readonly input: number; readonly output: number }) => unknown
}

/** Faster than the models write, so an answer that was cut short is never counted too low. */
const TOKENS_PER_SECOND = 400

/**
 * Counts what a request used. The provider says so only at the end of each step, so a step that was cut
 * short is estimated from the length of the question and the time it ran.
 */
const createMeter = (questionLength: number, onDone: Options['onDone']) => {
  let used = { input: 0, output: 0 }
  let stepStarted = performance.now()
  let isAccepted = false
  let isDone = false
  const finish = (extra = { input: 0, output: 0 }) => {
    if (isDone) return undefined
    isDone = true
    return onDone?.({ input: used.input + extra.input, output: used.output + extra.output })
  }
  const unfinishedStep = () => ({
    input: questionLength,
    output: Math.min(CHAT_LIMITS.outputTokens, Math.ceil(((performance.now() - stepStarted) / 1000) * TOKENS_PER_SECOND)),
  })
  return {
    // The first of these comes from the library, before the provider has accepted the request.
    onChunk: ({ chunk }: { readonly chunk: { readonly type: string } }) => { if (chunk.type !== 'start' && chunk.type !== 'error') isAccepted = true },
    onStepEnd: ({ usage }: { readonly usage: LanguageModelUsage }) => {
      used = { input: used.input + (usage.inputTokens ?? 0), output: used.output + (usage.outputTokens ?? 0) }
      stepStarted = performance.now()
      isAccepted = false
    },
    onEnd: async () => { await finish() },
    onAbort: async () => { await finish(unfinishedStep()) },
    onError: async ({ error }: { readonly error: unknown }) => {
      console.error('The AI request failed', error)
      // A request the provider refused outright costs nothing.
      await finish(isAccepted ? unfinishedStep() : undefined)
    },
  }
}

export const askAssistant = (model: LanguageModel, { messages, circuit }: Question, { abortSignal, onDone }: Options = {}) => {
  // Only the last message carries the circuit: older versions of it would cost tokens and could mislead.
  const withCircuit = (text: string, index: number) => (circuit && index === messages.length - 1 ? `${describeCircuit(circuit)}\n\n${text}` : text)
  const sent = messages.map(({ role, text }, index) => ({ role, content: withCircuit(text, index) }))
  const instructions = circuit ? CHANGE_INSTRUCTIONS : CREATE_INSTRUCTIONS
  return streamText({
    model, instructions, messages: sent,
    tools: { create_circuit: createTool, propose_changes: proposeTool(circuit ?? circuitFrom([])) } satisfies Tools,
    // The model is told about one tool only.
    activeTools: [circuit ? 'propose_changes' : 'create_circuit'],
    // Ends after the closing sentence, or when the model has used up its attempts.
    stopWhen: isStepCount(CHAT_LIMITS.steps),
    maxOutputTokens: CHAT_LIMITS.outputTokens,
    ...(abortSignal ? { abortSignal } : {}),
    ...createMeter(sent.reduce((sum, { content }) => sum + content.length, instructions.length), onDone),
  })
}
