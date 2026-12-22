import { z } from 'zod'

export const CHAT_LIMITS = { messageLength: 2000, messages: 20, steps: 4, outputTokens: 8000 } as const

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
  const recent = messages.slice(-CHAT_LIMITS.messages)
  return recent.slice(Math.max(0, recent.findIndex(({ role }) => role === 'user')))
}
