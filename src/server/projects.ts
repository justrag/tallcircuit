import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders, setResponseHeader } from '@tanstack/react-start/server'
import { projectInput, type Outcome } from '#/application/projects'
import { fail } from '#/domain/result'
import type { ProjectService, Reply } from './projectService'
import { projectServiceFrom } from './setup'

let shared: { readonly service: ProjectService | undefined } | undefined

/** Connects on first use, so the app also runs without a database. */
const run = async <Value>(work: (service: ProjectService, headers: Headers) => Promise<Reply<Value>>): Promise<Outcome<Value>> => {
  try {
    shared ??= { service: projectServiceFrom(process.env) }
    if (!shared.service) return fail('unavailable')
    const { outcome, cookies } = await work(shared.service, getRequestHeaders())
    if (cookies.length > 0) setResponseHeader('set-cookie', [...cookies])
    return outcome
  } catch (error) {
    // The browser gets no details: they could describe the database.
    console.error('A project request failed', error)
    return fail('unavailable')
  }
}

export const listProjects = createServerFn().handler(() => run((service, headers) => service.list(headers)))

export const createProject = createServerFn({ method: 'POST' }).validator(projectInput.create)
  .handler(({ data }) => run((service, headers) => service.create(headers, data)))

export const loadProject = createServerFn().validator(projectInput.id)
  .handler(({ data }) => run((service, headers) => service.load(headers, data)))

export const saveProject = createServerFn({ method: 'POST' }).validator(projectInput.save)
  .handler(({ data }) => run((service, headers) => service.save(headers, data)))

export const renameProject = createServerFn({ method: 'POST' }).validator(projectInput.rename)
  .handler(({ data }) => run((service, headers) => service.rename(headers, data)))

export const deleteProject = createServerFn({ method: 'POST' }).validator(projectInput.id)
  .handler(({ data }) => run((service, headers) => service.remove(headers, data)))

export const loadHistory = createServerFn().validator(projectInput.id)
  .handler(({ data }) => run((service, headers) => service.history(headers, data)))

export const loadRevision = createServerFn().validator(projectInput.revision)
  .handler(({ data }) => run((service, headers) => service.loadRevision(headers, data)))

export const restoreRevision = createServerFn({ method: 'POST' }).validator(projectInput.restore)
  .handler(({ data }) => run((service, headers) => service.restore(headers, data)))
