import { useState } from 'react'
import type { Outcome, ProjectError } from '#/application/projects'

export const describeError = (error: ProjectError): string => {
  switch (error) {
    case 'unavailable':
      return 'Projects are not available at the moment. Your unsaved changes are still in this browser.'
    case 'not-found':
      return 'This project does not exist, or it is not yours.'
    case 'too-many':
      return 'You have reached the limit. A project can have 500 versions, and you can have 100 projects and 20 MB in all.'
    case 'too-many-guests':
      return 'Too many new visitors have saved from your network today. Try again tomorrow. Your circuit is still in this browser.'
    case 'invalid':
      return 'This circuit cannot be saved. Check that it has no more than 100 parts.'
    case 'conflict':
      return 'This project was changed in another tab.'
  }
}

/** Runs one request at a time and remembers whether the last one failed. */
export const useRequest = () => {
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<ProjectError>()
  const run = async <Value>(request: () => Promise<Outcome<Value>>): Promise<Outcome<Value>> => {
    setIsBusy(true)
    setError(undefined)
    const outcome = await request().catch((cause: unknown): Outcome<Value> => {
      console.error('Request failed', cause)
      return { ok: false, error: 'unavailable' }
    })
    setIsBusy(false)
    if (!outcome.ok) setError(outcome.error)
    return outcome
  }
  return { isBusy, error, run }
}
