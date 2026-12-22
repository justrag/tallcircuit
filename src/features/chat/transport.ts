import { DefaultChatTransport } from 'ai'
import { CHAT_LIMITS } from '#/application/chat'
import type { AssistantMessage } from '#/server/chat'
import { toChatMessages } from './useDescribe'

export const chatTransport = new DefaultChatTransport<AssistantMessage>({
  api: '/api/chat',
  prepareSendMessagesRequest: ({ messages }) => ({ body: { messages: toChatMessages(messages).slice(-CHAT_LIMITS.messages) } }),
})
