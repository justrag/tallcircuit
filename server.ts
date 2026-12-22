/** Runs the built app: brings the database up to date, then serves pages and files. `pnpm build` comes first. */
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { serve, type ServerMiddleware } from 'srvx'
import { staticMiddleware } from 'srvx/static'

const PORT = Number(process.env['PORT'] ?? 3000)

const migrateDatabase = async (address: string) => {
  const database = drizzle(address)
  try {
    await migrate(database, { migrationsFolder: 'drizzle' })
  } finally {
    await database.$client.end()
  }
}

/** Limits what a browser lets other sites do with our pages. */
const protect: ServerMiddleware = async (_request, next) => {
  const response = await next()
  const headers = new Headers(response.headers)
  headers.set('x-content-type-options', 'nosniff')
  headers.set('x-frame-options', 'DENY')
  headers.set('referrer-policy', 'strict-origin-when-cross-origin')
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

/** File names under /assets change with their content, so browsers can keep them. */
const cache: ServerMiddleware = async (request, next) => {
  const response = await next()
  if (response.ok && new URL(request.url).pathname.startsWith('/assets/')) response.headers.set('cache-control', 'public, max-age=31536000, immutable')
  return response
}

const address = process.env['DATABASE_URL']?.trim()
if (address) await migrateDatabase(address)

const entry = new URL('dist/server/server.js', import.meta.url).href
const app = ((await import(entry)) as { readonly default: { readonly fetch: (request: Request) => Response | Promise<Response> } }).default

const server = serve({
  port: PORT,
  middleware: [protect, cache, staticMiddleware({ dir: 'dist/client' })],
  // More than the largest circuit with its conversation.
  maxRequestBodySize: 2_000_000,
  // Lets AI answers that are being written finish when a new version takes over.
  gracefulShutdown: { gracefulTimeout: 25 },
  fetch: (request) => app.fetch(request),
})
await server.ready()

// Finds mistakes in the settings now, not when the first visitor arrives.
const health = await fetch(`http://localhost:${PORT}/api/health`)
if (!health.ok) {
  console.error('The app is not healthy. The messages above say why.')
  process.exit(1)
}
