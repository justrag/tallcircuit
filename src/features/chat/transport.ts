import { DefaultChatTransport } from 'ai'
import { recentMessages } from '#/application/chat'
import type { AssistantMessage } from '#/server/chat'
import { toChatMessages } from './useDescribe'

export const chatTransport = new DefaultChatTransport<AssistantMessage>({
  api: '/api/chat',
  prepareSendMessagesRequest: ({ messages, body }) => ({ body: { ...body, messages: recentMessages(toChatMessages(messages)) } }),
})
