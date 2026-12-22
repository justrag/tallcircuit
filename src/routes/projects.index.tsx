import { createFileRoute, useRouter } from '@tanstack/react-router'
import { z } from 'zod'
import type { Outcome } from '#/application/projects'
import { AccountPanel } from '#/features/projects/AccountPanel'
import { ProjectList } from '#/features/projects/ProjectList'
import { endSession } from '#/features/projects/session'
import { useAccount } from '#/features/projects/useAccount'
import { describeError, useRequest } from '#/features/projects/useRequest'
import { loadAccount } from '#/server/account'
import { deleteProject, listProjects, renameProject } from '#/server/projects'

export const Route = createFileRoute('/projects/')({
  head: () => ({ meta: [{ title: 'Your projects – TallCircuit' }] }),
  validateSearch: z.object({ signIn: z.literal('failed').optional().catch(undefined) }),
  loader: async () => {
    const [projects, account] = await Promise.all([listProjects(), loadAccount()])
    return { projects, account }
  },
  component: Projects,
})

function Projects() {
  const { projects: loaded, account } = Route.useLoaderData()
  const { signIn } = Route.useSearch()
  const router = useRouter()
  const { isLeaving, accountError, enter, leave } = useAccount()
  const { isBusy, error, run } = useRequest()
  const change = async (request: () => Promise<Outcome<null>>) => {
    await run(request)
    await router.invalidate()
  }
  const problem = loaded.ok ? error : loaded.error
  return (
    <ProjectList
      projects={loaded.ok ? loaded.value : []} isBusy={isBusy} error={problem && describeError(problem)}
      account={
        <AccountPanel
          account={account} isBusy={isBusy || isLeaving} onSignIn={enter} onSignOut={leave}
          error={accountError ?? (signIn === 'failed' && account.name === undefined ? 'You were not signed in. Your projects are unchanged. You can try again.' : undefined)}
        />
      }
      onRename={(id, name) => { void change(() => renameProject({ data: { id, name } })) }}
      onDelete={(id) => {
        endSession(id)
        void change(() => deleteProject({ data: { id } }))
      }}
    />
  )
}
