import { z } from 'zod'

export const CHAT_LIMITS = { messageLength: 2000, messages: 20, steps: 4, outputTokens: 8000 } as const

const message = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().trim().min(1).max(CHAT_LIMITS.messageLength),
})

/** What the browser sends: the conversation as plain text, ending with the user's message. */
export const chatRequest = z.object({
  messages: z.array(message).min(1).max(CHAT_LIMITS.messages).refine((messages) => messages.at(-1)?.role === 'user', 'The last message must be from the user.'),
})

export type ChatMessage = z.infer<typeof message>
