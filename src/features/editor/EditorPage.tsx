import { useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { emptyDocument, type CircuitDocument } from '#/domain/document'
import type { Example } from '#/domain/examples'
import { chatToSave } from '#/application/projects'
import { createProject } from '#/server/projects'
import { runElkInWorker } from '../canvas/elk'
import { layoutCircuit } from '../canvas/layout'
import { chatTransport } from '../chat/transport'
import { keepSession } from '../projects/session'
import { describeError, useRequest } from '../projects/useRequest'
import { loadDraft, removeDraft, saveDraft } from './draftStorage'
import { Editor } from './Editor'
import { createEditorStore, type EditorStore } from './store'

type State =
  | { readonly status: 'loading' | 'failed' }
  | { readonly status: 'ready'; readonly store: EditorStore; readonly original: CircuitDocument }

/** Opens an example or an empty circuit, continuing from the draft in this browser if there is one. */
export const EditorPage = ({ example, initialDescription }: { readonly example: Example | undefined; readonly initialDescription?: string | undefined }) => {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [storageFailed, setStorageFailed] = useState(false)
  const [title, setTitle] = useState(example?.title ?? 'New circuit')
  const { isBusy, error, run } = useRequest()
  const navigate = useNavigate()
  const draftName = example?.id ?? 'new'

  useEffect(() => {
    const name = example?.id ?? 'new'
    const controller = new AbortController()
    const open = async () => {
      const original = example ? await layoutCircuit(runElkInWorker, example.circuit) : emptyDocument
      if (controller.signal.aborted) return
      const store = createEditorStore(loadDraft(window.localStorage, name) ?? original)
      const stop = store.subscribe(({ history }, before) => {
        if (history.present !== before.history.present) setStorageFailed(!saveDraft(window.localStorage, name, history.present))
      })
      controller.signal.addEventListener('abort', stop)
      setState({ status: 'ready', store, original })
    }
    open().catch((error: unknown) => {
      console.error('Could not open the circuit', error)
      if (!controller.signal.aborted) setState({ status: 'failed' })
    })
    return () => { controller.abort() }
  }, [example])

  /** Turns the draft into a project, and continues editing it there. */
  const save = async (store: EditorStore) => {
    const document = store.getState().history.present
    const outcome = await run<string>(() => createProject({ data: { name: title, document, chat: chatToSave(store.getState().chat) } }))
    if (!outcome.ok) return
    keepSession(outcome.value, { store, revision: 1, saved: document })
    await navigate({ to: '/projects/$projectId', params: { projectId: outcome.value }, replace: true })
    removeDraft(window.localStorage, draftName)
  }

  switch (state.status) {
    case 'loading':
      return <p className="page-message">Drawing the circuit…</p>
    case 'failed':
      return <p className="page-message" role="alert">The circuit could not be opened. Reload the page to try again.</p>
    case 'ready':
      return (
        <Editor
          store={state.store} original={state.original} title={title} runElk={runElkInWorker} transport={chatTransport}
          initialDescription={initialDescription} storageFailed={storageFailed}
          saving={{
            saved: undefined, isBusy, isOutdated: false, error: error && describeError(error),
            onSave: () => { void save(state.store) }, onRename: setTitle,
          }}
        />
      )
  }
}
