import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { projectInput, type ProjectError } from '#/application/projects'
import type { CircuitDocument } from '#/domain/document'
import { loadProjectDraft, removeProjectDraft } from '#/features/editor/draftStorage'
import { HistoryView } from '#/features/projects/HistoryView'
import { ProjectMissing } from '#/features/projects/ProjectMissing'
import { endSession } from '#/features/projects/session'
import { describeError, useRequest } from '#/features/projects/useRequest'
import { loadHistory, loadRevision, restoreRevision } from '#/server/projects'

type Version = { readonly number: number; readonly document: CircuitDocument }
type Shown = { readonly shown?: Version; readonly compared?: Version; readonly problem?: ProjectError }
const NOT_SHOWN: Shown = {}

export const Route = createFileRoute('/projects/$projectId/history')({
  // A version that makes no sense is ignored, and the current one is shown.
  validateSearch: z.object({ version: z.int().positive().optional().catch(undefined), compare: z.int().positive().optional().catch(undefined) }),
  loaderDeps: ({ search: { version, compare } }) => ({ version, compare }),
  loader: async ({ params, deps: { version, compare } }) => {
    const input = projectInput.id.safeParse({ id: params.projectId })
    const history = input.success ? await loadHistory({ data: input.data }) : undefined
    if (!history || (!history.ok && history.error === 'not-found')) throw notFound()
    if (!history.ok) return { history, version: NOT_SHOWN }
    const number = version ?? history.value.current
    const other = compare === number ? undefined : compare
    const [document, compared] = await Promise.all([
      loadRevision({ data: { id: params.projectId, number } }),
      other === undefined ? undefined : loadRevision({ data: { id: params.projectId, number: other } }),
    ])
    const problem = document.ok ? (compared?.ok === false ? compared.error : undefined) : document.error
    const result: Shown = {
      ...(document.ok ? { shown: { number, document: document.value } } : {}),
      ...(other !== undefined && compared?.ok ? { compared: { number: other, document: compared.value } } : {}),
      ...(problem ? { problem } : {}),
    }
    return { history, version: result }
  },
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.history.ok ? `History of ${loaderData.history.value.name} – TallCircuit` : 'TallCircuit' }] }),
  notFoundComponent: () => <ProjectMissing />,
  component: ProjectHistory,
})

function ProjectHistory() {
  const { projectId: id } = Route.useParams()
  const { history, version: { shown, compared, problem } } = Route.useLoaderData()
  const navigate = useNavigate()
  const { isBusy, error, run } = useRequest()
  if (!history.ok) return <ProjectMissing error={history.error} />
  const { name, current, revisions } = history.value
  const restore = async (number: number) => {
    const outcome = await run<number>(() => restoreRevision({ data: { id, number, expected: current } }))
    if (!outcome.ok) return
    removeProjectDraft(window.localStorage, id)
    endSession(id)
    await navigate({ to: '/projects/$projectId', params: { projectId: id } })
  }
  const message = () => {
    if (error === 'conflict') return 'A newer version was saved in another tab. Reload the page and try again.'
    if (error === undefined && problem === 'not-found') return 'This version does not exist.'
    const cause = error ?? problem
    return cause && describeError(cause)
  }
  return (
    <HistoryView
      id={id} name={name} current={current} revisions={revisions} shown={shown} compared={compared} isBusy={isBusy} error={message()}
      hasUnsavedChanges={() => loadProjectDraft(window.localStorage, id) !== undefined}
      onRestore={(number) => { void restore(number) }}
    />
  )
}
