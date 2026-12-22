import type { z } from 'zod'
import {
  createProject, loadProject, loadRevision, restoreRevision, saveProject,
  type Outcome, type Project, type ProjectId, type projectInput, type ProjectRepository, type ProjectSummary, type RevisionSummary, type UserId,
} from '#/application/projects'
import type { CircuitDocument } from '#/domain/document'
import { fail, succeed } from '#/domain/result'
import type { Accounts } from './auth'
import type { NewGuest } from './gate'

type Input<Name extends keyof typeof projectInput> = z.infer<(typeof projectInput)[Name]>

/** An answer for the browser, and any cookies to send with it. */
export type Reply<Value> = { readonly outcome: Outcome<Value>; readonly cookies: readonly string[] }

export type History = { readonly name: string; readonly current: number; readonly revisions: readonly RevisionSummary[] }

/**
 * Everything the browser can do with projects.
 * The owner always comes from the request's own cookie, never from what the browser says.
 */
export const createProjectService = ({ projects, accounts, newGuest }: { readonly projects: ProjectRepository; readonly accounts: Accounts; readonly newGuest: NewGuest }) => {
  const asOwner = async <Value>(headers: Headers, ifNobody: Outcome<Value>, work: (owner: UserId) => Promise<Outcome<Value>>): Promise<Reply<Value>> => {
    const { user, cookies } = await accounts.identify(headers)
    return { outcome: user ? await work(user.id) : ifNobody, cookies }
  }
  const nothing = fail('not-found' as const)
  const done = (isFound: boolean) => (isFound ? succeed(null) : nothing)

  return {
    list: (headers: Headers) =>
      asOwner<readonly ProjectSummary[]>(headers, succeed([]), async (owner) => succeed(await projects.list(owner))),

    /** Saving creates a guest account for someone who has none yet. */
    create: async (headers: Headers, input: Input<'create'>): Promise<Reply<ProjectId>> => {
      const known = await accounts.identify(headers)
      const { user, cookies } = known.user ? known : (await newGuest(headers)) ?? known
      return { outcome: user ? await createProject(projects, user.id, input) : fail('too-many-guests'), cookies }
    },

    load: (headers: Headers, { id }: Input<'id'>) =>
      asOwner<Project>(headers, nothing, (owner) => loadProject(projects, owner, id)),

    save: (headers: Headers, input: Input<'save'>) =>
      asOwner<number>(headers, nothing, (owner) => saveProject(projects, owner, input)),

    rename: (headers: Headers, { id, name }: Input<'rename'>) =>
      asOwner<null>(headers, nothing, async (owner) => done(await projects.rename(owner, id, name))),

    remove: (headers: Headers, { id }: Input<'id'>) =>
      asOwner<null>(headers, nothing, async (owner) => done(await projects.remove(owner, id))),

    history: (headers: Headers, { id }: Input<'id'>) =>
      asOwner<History>(headers, nothing, async (owner) => {
        const [project, revisions] = await Promise.all([projects.load(owner, id), projects.listRevisions(owner, id)])
        return project ? succeed({ name: project.name, current: project.revision, revisions }) : nothing
      }),

    loadRevision: (headers: Headers, { id, number }: Input<'revision'>) =>
      asOwner<CircuitDocument>(headers, nothing, (owner) => loadRevision(projects, owner, id, number)),

    restore: (headers: Headers, input: Input<'restore'>) =>
      asOwner<number>(headers, nothing, (owner) => restoreRevision(projects, owner, input)),
  }
}

export type ProjectService = ReturnType<typeof createProjectService>
