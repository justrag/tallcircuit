import { createFileRoute, useRouter } from '@tanstack/react-router'
import type { Outcome } from '#/application/projects'
import { ProjectList } from '#/features/projects/ProjectList'
import { endSession } from '#/features/projects/session'
import { describeError, useRequest } from '#/features/projects/useRequest'
import { deleteProject, listProjects, renameProject } from '#/server/projects'

export const Route = createFileRoute('/projects/')({
  head: () => ({ meta: [{ title: 'Your projects – TallCircuit' }] }),
  loader: () => listProjects(),
  component: Projects,
})

function Projects() {
  const loaded = Route.useLoaderData()
  const router = useRouter()
  const { isBusy, error, run } = useRequest()
  const change = async (request: () => Promise<Outcome<null>>) => {
    await run(request)
    await router.invalidate()
  }
  const problem = loaded.ok ? error : loaded.error
  return (
    <ProjectList
      projects={loaded.ok ? loaded.value : []} isBusy={isBusy} error={problem && describeError(problem)}
      onRename={(id, name) => { void change(() => renameProject({ data: { id, name } })) }}
      onDelete={(id) => {
        endSession(id)
        void change(() => deleteProject({ data: { id } }))
      }}
    />
  )
}
