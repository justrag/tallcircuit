import { createFileRoute } from '@tanstack/react-router'
import { services } from '#/server/setup'

/** GitHub and Google send the browser here. It is the only part of the sign-in library that is reachable from outside. */
export const Route = createFileRoute('/api/auth/callback/$provider')({
  server: {
    handlers: {
      GET: ({ request }) => services().stored?.accounts.finishSignIn(request) ?? new Response('Not found', { status: 404 }),
    },
  },
})
