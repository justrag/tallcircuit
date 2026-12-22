import { createFileRoute, useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { recordings } from '#/application/recordings'
import { examples } from '#/domain/examples'
import { EditorPage } from '#/features/editor/EditorPage'

const search = z.object({
  example: z.enum(examples.map(({ id }) => id)).optional().catch(undefined),
  recorded: z.enum(recordings.map(({ id }) => id)).optional().catch(undefined),
})

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** What the user asked for on the home page. Kept out of the address. */
    description?: string
  }
}

export const Route = createFileRoute('/edit')({
  validateSearch: search,
  // The canvas needs the browser, so the server sends only the page around it.
  ssr: 'data-only',
  component: EditPage,
})

function EditPage() {
  const { example, recorded } = Route.useSearch()
  const navigate = useNavigate()
  const description = useRouterState({ select: ({ location }) => location.state.description })
  const [initialDescription] = useState(description)
  // Forgets the description once taken, so reloading the page does not send it again.
  useEffect(() => {
    if (description !== undefined) void navigate({ to: '/edit', search: true, replace: true, state: {} })
  }, [description, navigate])
  return (
    <EditorPage
      key={example ?? recorded ?? 'new'} initialDescription={initialDescription}
      example={examples.find(({ id }) => id === example)} recording={recordings.find(({ id }) => id === recorded)}
    />
  )
}
