import { z } from 'zod'

export const CHAT_LIMITS = { messageLength: 2000, messages: 20, conversationLength: 12_000, circuitLength: 20_000, steps: 4, outputTokens: 8000, seconds: 120 } as const

export const chatMessage = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().trim().min(1).max(CHAT_LIMITS.messageLength),
})

/** What the browser sends: the conversation as plain text, ending with the user's message. */
export const chatRequest = z.object({
  /** What is on the canvas, if anything. It is checked separately. */
  circuit: z.unknown().optional(),
  messages: z.array(chatMessage).min(1).max(CHAT_LIMITS.messages).refine((messages) => messages.at(-1)?.role === 'user', 'The last message must be from the user.'),
})

export type ChatMessage = z.infer<typeof chatMessage>

/** The newest messages that fit in one request. The conversation a model gets has to start with the user. */
export const recentMessages = (messages: readonly ChatMessage[]): readonly ChatMessage[] => {
  const newest = messages.slice(-CHAT_LIMITS.messages)
  const lengthFrom = (start: number) => newest.slice(start).reduce((sum, { text }) => sum + text.length, 0)
  const start = newest.findIndex(({ role }, index) => role === 'user' && lengthFrom(index) <= CHAT_LIMITS.conversationLength)
  return newest.slice(Math.max(0, start))
}

/**
 * The most tokens one request can use, for reserving its cost. A character is at most about one token here.
 * Each step sends everything again, with the answers of the steps before it.
 */
export const mostTokens = (() => {
  const { conversationLength, circuitLength, steps, outputTokens } = CHAT_LIMITS
  const instructions = 6000
  const earlierAnswers = (outputTokens * (steps - 1)) / 2
  return { input: steps * (instructions + conversationLength + circuitLength + earlierAnswers), output: steps * outputTokens }
})()
