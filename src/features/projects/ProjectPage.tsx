import { useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { readDocument } from '#/application/documentSchema'
import { chatToSave, type Outcome, type Project } from '#/application/projects'
import { createProject, loadProject, renameProject, saveProject } from '#/server/projects'
import { runElkInWorker } from '../canvas/elk'
import { chatTransport } from '../chat/transport'
import { loadProjectDraft, removeProjectDraft, saveProjectDraft } from '../editor/draftStorage'
import { Editor } from '../editor/Editor'
import { endSession, isSaved, keepSession, openSession, sessionOf, type Session } from './session'
import { describeError, useRequest } from './useRequest'

const open = (project: Project, session: Session | undefined): Session => {
  const document = readDocument(project.document)
  if (!document) throw new Error('The server sent a damaged project.')
  return openSession({ revision: project.revision, document, chat: project.chat }, session, loadProjectDraft(window.localStorage, project.id))
}

/** The editor for a saved project. It runs only in the browser. */
export const ProjectPage = ({ loaded }: { readonly loaded: Project }) => {
  const { id } = loaded
  const navigate = useNavigate()
  const [session, setSession] = useState(() => open(loaded, sessionOf(id)))
  const [name, setName] = useState(loaded.name)
  const [timesDiscarded, setTimesDiscarded] = useState(0)
  const [isOutdated, setIsOutdated] = useState(session.revision < loaded.revision)
  const [storageFailed, setStorageFailed] = useState(false)
  const { isBusy, error, run } = useRequest()
  const { store, revision, saved } = session

  useEffect(() => {
    keepSession(id, session)
    return store.subscribe(({ history }, before) => {
      if (history.present === before.history.present) return
      if (isSaved(session)) removeProjectDraft(window.localStorage, id)
      else setStorageFailed(!saveProjectDraft(window.localStorage, id, { revision: session.revision, document: history.present }))
    })
  }, [id, session, store])

  const save = async () => {
    const document = store.getState().history.present
    const outcome = await run<number>(() => saveProject({ data: { id, expected: revision, document, chat: chatToSave(store.getState().chat) } }))
    if (outcome.ok) {
      removeProjectDraft(window.localStorage, id)
      setSession({ store, revision: outcome.value, saved: document })
    } else if (outcome.error === 'conflict') setIsOutdated(true)
  }
  const saveCopy = async () => {
    const document = store.getState().history.present
    const outcome = await run<string>(() => createProject({ data: { name, document, chat: chatToSave(store.getState().chat) } }))
    if (!outcome.ok) return
    keepSession(outcome.value, { store, revision: 1, saved: document })
    await navigate({ to: '/projects/$projectId', params: { projectId: outcome.value } })
    removeProjectDraft(window.localStorage, id)
    endSession(id)
  }
  const discard = async () => {
    const outcome = await run<Project>(() => loadProject({ data: { id } }))
    if (!outcome.ok) return
    removeProjectDraft(window.localStorage, id)
    setSession(open(outcome.value, undefined))
    setName(outcome.value.name)
    setIsOutdated(false)
    setTimesDiscarded((times) => times + 1)
  }
  const rename = async (next: string) => {
    setName(next)
    const outcome: Outcome<null> = await run<null>(() => renameProject({ data: { id, name: next } }))
    if (!outcome.ok) setName(name)
  }

  return (
    <Editor
      // After discarding, start again with nothing of the old circuit on screen.
      key={timesDiscarded}
      store={store} title={name} original={saved ?? loaded.document} runElk={runElkInWorker} transport={chatTransport} storageFailed={storageFailed}
      saving={{
        saved, isBusy, isOutdated, historyHref: `/projects/${id}/history`,
        error: error === undefined || error === 'conflict' ? undefined : describeError(error),
        onSave: () => { void save() },
        onSaveCopy: () => { void saveCopy() },
        onDiscard: () => { void discard() },
        onRename: (next) => { void rename(next) },
      }}
    />
  )
}
