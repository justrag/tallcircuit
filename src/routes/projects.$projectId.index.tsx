import { createFileRoute, notFound } from '@tanstack/react-router'
import { projectInput } from '#/application/projects'
import { ProjectMissing } from '#/features/projects/ProjectMissing'
import { ProjectPage } from '#/features/projects/ProjectPage'
import { loadProject } from '#/server/projects'

export const Route = createFileRoute('/projects/$projectId/')({
  loader: async ({ params }) => {
    const input = projectInput.id.safeParse({ id: params.projectId })
    const outcome = input.success ? await loadProject({ data: input.data }) : undefined
    if (!outcome || (!outcome.ok && outcome.error === 'not-found')) throw notFound()
    return outcome
  },
  // An old copy must not be shown while a newer one loads: the editor would continue from it.
  gcTime: 0,
  // The canvas needs the browser, so the server sends only the data.
  ssr: 'data-only',
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.ok ? `${loaderData.value.name} – TallCircuit` : 'TallCircuit' }] }),
  notFoundComponent: () => <ProjectMissing />,
  component: OpenProject,
})

function OpenProject() {
  const outcome = Route.useLoaderData()
  return outcome.ok ? <ProjectPage key={outcome.value.id} loaded={outcome.value} /> : <ProjectMissing error={outcome.error} />
}
