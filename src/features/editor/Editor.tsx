import './editor.css'
import { ReactFlowProvider, useReactFlow } from '@xyflow/react'
import type { ChatTransport } from 'ai'
import { useCallback, useMemo, useRef, useState } from 'react'
import { readProjectName } from '#/application/projects'
import { nextStep, type Recording } from '#/application/recordings'
import type { Circuit, PartKind } from '#/domain/circuit'
import type { CircuitDocument } from '#/domain/document'
import type { AssistantMessage } from '#/server/chat'
import { CircuitCanvas } from '../canvas/CircuitCanvas'
import { layoutCircuit, type RunElk } from '../canvas/layout'
import { TextField } from '../canvas/TextField'
import { ReviewPanel } from '../review/ReviewPanel'
import { DescribePanel } from '../chat/DescribePanel'
import { withRecording } from '../chat/recordedTransport'
import { useDescribe } from '../chat/useDescribe'
import { EditorContext, useEditor, useEditorActions } from './EditorContext'
import { ConnectionsPanel } from './ConnectionsPanel'
import { Palette } from './Palette'
import { ResultsTable } from './ResultsTable'
import { SaveNotice } from './SaveNotice'
import { Status } from './Status'
import { currentSolution, isAnswerCurrent, type EditorStore } from './store'
import { useMediaQuery } from './useMediaQuery'
import { useShortcuts } from './useShortcuts'

export type Saving = {
  /** The document as last saved. Undefined if this version of it never was. */
  readonly saved: CircuitDocument | undefined
  readonly isBusy: boolean
  /** True if another tab has saved a newer version. */
  readonly isOutdated: boolean
  readonly error: string | undefined
  readonly historyHref?: string
  readonly onSave: () => void
  readonly onSaveCopy?: () => void
  readonly onDiscard?: () => void
  readonly onRename: (name: string) => void
}

type Props = {
  readonly store: EditorStore
  readonly title: string
  /** What "Start over" goes back to. */
  readonly original: CircuitDocument
  readonly runElk: RunElk
  readonly transport: ChatTransport<AssistantMessage>
  /** A description to send to the AI as soon as the editor opens. */
  readonly initialDescription?: string | undefined
  /** Real answers to play instead of asking the AI. */
  readonly recording?: Recording | undefined
  /** Shown when the browser will not store the draft. */
  readonly storageFailed?: boolean
  readonly saving: Saving
}

const ignore = () => undefined

const Workspace = ({ title, original, runElk, transport, initialDescription, recording, storageFailed = false, saving }: Omit<Props, 'store'>) => {
  const actions = useEditorActions()
  const document = useEditor(({ history }) => history.present)
  const canUndo = useEditor(({ history }) => history.past.length > 0)
  const canRedo = useEditor(({ history }) => history.future.length > 0)
  const selection = useEditor((state) => state.selection)
  const answer = useEditor((state) => state.answer)
  const isCurrent = useEditor(isAnswerCurrent)
  const solution = useEditor(currentSolution)
  const review = useEditor((state) => state.review)
  const chat = useEditor((state) => state.chat)
  const fitRequest = useEditor((state) => state.fitRequest)
  const isWide = !useMediaQuery('(max-width: 47.99rem)')
  const [tidying, setTidying] = useState<'no' | 'yes' | 'failed'>('no')
  const { screenToFlowPosition } = useReactFlow()
  const canvas = useRef<HTMLDivElement>(null)
  const connections = useRef<HTMLSelectElement>(null)
  const draw = useCallback(
    async (circuit: Circuit) => { actions.replace(await layoutCircuit(runElk, circuit)) },
    [actions, runElk],
  )
  const { components } = document.circuit
  const played = useMemo(() => (recording ? withRecording(transport, recording) : transport), [transport, recording])
  const describe = useDescribe({
    transport: played, circuit: components.length > 0 ? document.circuit : undefined, history: chat, onHistory: actions.setChat,
    onCircuit: draw, onProposal: actions.propose, initial: initialDescription,
  })
  // The circuit must not change while the AI or the layout is working on it, during a review, or while it is being saved.
  const isLocked = review !== undefined || tidying === 'yes' || describe.status !== 'idle' || saving.isBusy
  const editable = isWide && !isLocked
  const toggleSwitch = isLocked ? ignore : actions.toggleSwitch
  const isSaved = document === saving.saved
  const isProject = saving.historyHref !== undefined
  const canSave = !isSaved && !isLocked && !saving.isOutdated && (isProject || components.length > 0)
  useShortcuts(actions, editable, canSave ? saving.onSave : undefined, () => { connections.current?.focus() })

  const add = (kind: PartKind['kind']) => {
    const box = canvas.current?.getBoundingClientRect()
    actions.add(kind, box ? screenToFlowPosition({ x: box.x + box.width / 2, y: box.y + box.height / 2 }) : { x: 0, y: 0 })
  }
  const tidy = () => {
    setTidying('yes')
    draw(document.circuit).then(
      () => { setTidying('no') },
      (error: unknown) => {
        console.error('Circuit layout failed', error)
        setTidying('failed')
      },
    )
  }

  return (
    <div className="editor" data-editable={isWide}>
      <header className="toolbar">
        <a href="/" className="toolbar-home">TallCircuit</a>
        <h1>
          <span className="visually-hidden">{title}</span>
          <TextField label="Name of this circuit" text={title} parse={readProjectName} onChange={saving.onRename} />
        </h1>
        <nav aria-label="Project">
          <a href="/projects">Projects</a>
          {saving.historyHref !== undefined && <a href={saving.historyHref}>History</a>}
        </nav>
        {isWide && (
          <div className="toolbar-actions" role="group" aria-label="Edit">
            <button type="button" onClick={actions.undo} disabled={!canUndo || isLocked}>Undo</button>
            <button type="button" onClick={actions.redo} disabled={!canRedo || isLocked}>Redo</button>
            <button type="button" onClick={actions.rotateSelection} disabled={selection.parts.length === 0 || isLocked}>Rotate</button>
            <button type="button" onClick={actions.deleteSelection} disabled={selection.parts.length + selection.wires.length === 0 || isLocked}>Delete</button>
            <button type="button" onClick={tidy} disabled={components.length === 0 || isLocked}>Tidy up</button>
            <button type="button" onClick={() => { actions.replace(original) }} disabled={document === original || isLocked}>Start over</button>
          </div>
        )}
        <button type="button" className="save" onClick={saving.onSave} disabled={!canSave}>{saving.isBusy ? 'Saving…' : isSaved ? 'Saved' : 'Save'}</button>
        <button type="button" className="solve" onClick={actions.solve} disabled={components.length === 0 || review !== undefined}>Solve</button>
      </header>
      {isWide && <Palette onAdd={add} isDisabled={isLocked} />}
      <main className="editor-canvas" ref={canvas}>
        <SaveNotice
          isOutdated={saving.isOutdated} isBusy={saving.isBusy} error={saving.error}
          onSaveCopy={() => { saving.onSaveCopy?.() }} onDiscard={() => { saving.onDiscard?.() }}
        />
        <CircuitCanvas
          document={review?.preview ?? document} selection={selection} results={review ? undefined : solution?.parts}
          highlights={review?.highlights} label={review ? `Diagram with suggested changes: ${title}` : `Diagram: ${title}`}
          editable={editable} fitRequest={fitRequest}
          onSelect={actions.select} onMove={actions.move} onConnect={actions.connect}
          onSetValue={actions.setValue} onToggleSwitch={toggleSwitch}
        />
        <DescribePanel
          messages={describe.messages} status={describe.status} error={describe.error} hasCircuit={components.length > 0}
          recording={recording && { next: nextStep(recording, document.circuit)?.prompt, onPlay: describe.send }}
          isReviewing={review !== undefined} onSend={describe.send} onStop={describe.stop}
        />
      </main>
      <aside className="side" aria-label="Parts and results">
        {review
          ? <ReviewPanel review={review} onToggle={actions.toggleDecision} onAccept={actions.acceptReview} onCancel={actions.cancelReview} />
          : <Status answer={answer} isCurrent={isCurrent} isEmpty={components.length === 0} />}
        {tidying === 'failed' && <p className="problems" role="alert">The circuit could not be tidied. Try again.</p>}
        {storageFailed && <p className="problems" role="alert">This browser is not keeping your changes. They will be lost when you leave the page.</p>}
        {!review && components.length > 0 && (
          <ResultsTable
            components={components} results={solution?.parts} selected={selection.parts} editable={editable} isLocked={isLocked}
            onSelect={(id) => { actions.select({ parts: [id], wires: [] }) }} actions={actions}
          />
        )}
        {isWide && !review && components.length > 0 && (
          <ConnectionsPanel
            ref={connections} document={document} selected={selection.parts} isDisabled={isLocked}
            onSelect={(id) => { actions.select({ parts: [id], wires: [] }) }} onConnect={actions.connect} onDisconnect={actions.disconnect}
          />
        )}
        {!review && solution && components.some(({ kind }) => kind === 'lamp') && (
          <p className="footnote">Glow shows a lamp’s power compared with its rating. Real lamps change resistance as they heat up; these do not.</p>
        )}
      </aside>
    </div>
  )
}

export const Editor = ({ store, ...props }: Props) => (
  <EditorContext value={store}>
    <ReactFlowProvider>
      <Workspace {...props} />
    </ReactFlowProvider>
  </EditorContext>
)
