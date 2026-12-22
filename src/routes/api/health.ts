import { createFileRoute } from '@tanstack/react-router'
import { services } from '#/server/setup'

const isHealthy = async () => {
  try {
    return (await services().stored?.isReachable()) ?? true
  } catch (error) {
    console.error('The app cannot start', error)
    return false
  }
}

/** For the server that runs the app. It says nothing about what is wrong, because anyone can open it. */
export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async () => ((await isHealthy()) ? new Response('ok') : new Response('not ready', { status: 503 })),
    },
  },
})
