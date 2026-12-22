import { createFileRoute } from '@tanstack/react-router'
import { handleChat } from '#/server/chat'
import { services } from '#/server/setup'

export const Route = createFileRoute('/api/chat')({
  server: {
    handlers: {
      POST: ({ request }) => handleChat(request, () => ({ model: services().model, gate: services().stored?.gate })),
    },
  },
})
