import { DefaultChatTransport } from 'ai'
import { useEffect, useState } from 'react'
import { CHAT_LIMITS } from '#/application/chat'
import { emptyDocument, type CircuitDocument } from '#/domain/document'
import type { Example } from '#/domain/examples'
import type { AssistantMessage } from '#/server/chat'
import { runElkInWorker } from '../canvas/elk'
import { layoutCircuit } from '../canvas/layout'
import { toChatMessages } from '../chat/useDescribe'
import { loadDraft, saveDraft } from './draftStorage'
import { Editor } from './Editor'
import { createEditorStore, type EditorStore } from './store'

const transport = new DefaultChatTransport<AssistantMessage>({
  api: '/api/chat',
  prepareSendMessagesRequest: ({ messages }) => ({ body: { messages: toChatMessages(messages).slice(-CHAT_LIMITS.messages) } }),
})

type State =
  | { readonly status: 'loading' | 'failed' }
  | { readonly status: 'ready'; readonly store: EditorStore; readonly original: CircuitDocument }

/** Opens an example or an empty circuit, continuing from the draft in this browser if there is one. */
export const EditorPage = ({ example, initialDescription }: { readonly example: Example | undefined; readonly initialDescription?: string | undefined }) => {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [storageFailed, setStorageFailed] = useState(false)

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

  switch (state.status) {
    case 'loading':
      return <p className="page-message">Drawing the circuit…</p>
    case 'failed':
      return <p className="page-message" role="alert">The circuit could not be opened. Reload the page to try again.</p>
    case 'ready':
      return <Editor store={state.store} original={state.original} title={example?.title ?? 'New circuit'} runElk={runElkInWorker} transport={transport} initialDescription={initialDescription} storageFailed={storageFailed} />
  }
}
