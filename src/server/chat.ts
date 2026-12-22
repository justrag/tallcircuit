import { createUIMessageStreamResponse, toUIMessageStream, type LanguageModel } from 'ai'
import { askAssistant } from '#/adapters/assistant'
import { chatRequest, recentMessages } from '#/application/chat'
import { checkCircuit } from '#/application/documentSchema'

export type { AssistantMessage } from '#/adapters/assistant'

const problem = (status: number, message: string) => new Response(message, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } })

const readJson = async (request: Request): Promise<unknown> => {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}

/** Answers one chat request with a stream of text and tool results. */
export const handleChat = async (request: Request, model: LanguageModel | undefined): Promise<Response> => {
  if (!model) return problem(503, 'AI is not set up here. You can still draw circuits by hand.')
  const { success, data } = chatRequest.safeParse(await readJson(request))
  if (!success) return problem(400, 'This message cannot be sent. It may be empty or too long.')
  const circuit = data.circuit === undefined ? undefined : checkCircuit(data.circuit)
  if (data.circuit !== undefined && !circuit) return problem(400, 'The AI cannot work with this circuit. Check that it has no more than 100 parts.')
  const answer = askAssistant(model, { messages: recentMessages(data.messages), circuit: circuit?.components.length ? circuit : undefined }, request.signal)
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: answer.stream,
      sendReasoning: false,
      // Details stay in the server log. They can include request data.
      onError: () => 'The AI did not answer. Try again in a moment.',
    }),
  })
}
