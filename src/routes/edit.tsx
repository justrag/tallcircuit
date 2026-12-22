import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { examples } from '#/domain/examples'
import { EditorPage } from '#/features/editor/EditorPage'

const search = z.object({ example: z.enum(examples.map(({ id }) => id)).optional().catch(undefined) })

export const Route = createFileRoute('/edit')({
  validateSearch: search,
  // The canvas needs the browser, so the server sends only the page around it.
  ssr: 'data-only',
  component: EditPage,
})

function EditPage() {
  const { example } = Route.useSearch()
  return <EditorPage key={example ?? 'new'} example={examples.find(({ id }) => id === example)} />
}
