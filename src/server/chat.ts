import { createUIMessageStreamResponse, toUIMessageStream, type LanguageModel } from 'ai'
import { askAssistant } from '#/adapters/assistant'
import { CHAT_LIMITS, chatRequest, recentMessages } from '#/application/chat'
import { checkCircuit } from '#/application/documentSchema'
import { describeCircuit } from '#/application/proposeChanges'
import type { Gate } from './gate'

export type { AssistantMessage } from '#/adapters/assistant'

const problem = (status: number, message: string) => new Response(message, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } })

const readJson = async (request: Request): Promise<unknown> => {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}

type Assistant = { readonly model: LanguageModel | undefined; readonly gate?: Gate | undefined }

/** Without a gate there are no limits. That happens only in development. */
const NO_LIMITS: Gate = () => Promise.resolve({ ok: true, pass: { cookies: [], settle: () => Promise.resolve() } })

/** Answers one chat request with a stream of text and tool results. */
export const handleChat = async (request: Request, connect: () => Assistant): Promise<Response> => {
  // Another site must not be able to spend the requests of someone who visits it.
  if (request.headers.get('sec-fetch-site') === 'cross-site') return problem(403, 'This request came from another site.')
  try {
    const { model, gate = NO_LIMITS } = connect()
    if (!model) return problem(503, 'AI is not set up here. You can still draw circuits by hand, or open a recorded example from the home page.')
    const { success, data } = chatRequest.safeParse(await readJson(request))
    if (!success) return problem(400, 'This message cannot be sent. It may be empty or too long.')
    const circuit = data.circuit === undefined ? undefined : checkCircuit(data.circuit)
    const isTooLarge = circuit !== undefined && describeCircuit(circuit).length > CHAT_LIMITS.circuitLength
    if (data.circuit !== undefined && (!circuit || isTooLarge)) return problem(400, 'The AI cannot work with this circuit. Check that it has no more than 100 parts.')

    // Limits come last, so a request that cannot be answered does not count.
    const entry = await gate(request.headers)
    if (!entry.ok) return problem(429, entry.message)
    const { cookies, settle } = entry.pass
    const answer = askAssistant(
      model, { messages: recentMessages(data.messages), circuit: circuit?.components.length ? circuit : undefined },
      {
        abortSignal: AbortSignal.any([request.signal, AbortSignal.timeout(CHAT_LIMITS.seconds * 1000)]),
        // If this fails, the whole reserved amount stays counted, which is on the safe side.
        onDone: (used) => settle(used).catch((error: unknown) => { console.error('Could not record the cost of an AI request', error) }),
      },
    )
    // Reads to the end even if the browser goes away, because only the end says what the request cost.
    void answer.consumeStream()
    return createUIMessageStreamResponse({
      headers: cookies.map((cookie): [string, string] => ['set-cookie', cookie]),
      stream: toUIMessageStream({
        stream: answer.stream,
        sendReasoning: false,
        // Details stay in the server log. They can include request data.
        onError: () => 'The AI did not answer. Try again in a moment.',
      }),
    })
  } catch (error) {
    console.error('A chat request failed', error)
    return problem(503, 'The AI is not available at the moment. Try again later.')
  }
}
