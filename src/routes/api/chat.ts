import { createFileRoute } from '@tanstack/react-router'
import { handleChat } from '#/server/chat'
import { modelFrom } from '#/server/model'

export const Route = createFileRoute('/api/chat')({
  server: {
    handlers: {
      POST: ({ request }) => handleChat(request, modelFrom(process.env)),
    },
  },
})
