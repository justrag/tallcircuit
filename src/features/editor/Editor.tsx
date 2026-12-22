import './editor.css'
import { ReactFlowProvider, useReactFlow } from '@xyflow/react'
import { useRef, useState } from 'react'
import type { PartKind } from '#/domain/circuit'
import type { CircuitDocument } from '#/domain/document'
import { CircuitCanvas } from '../canvas/CircuitCanvas'
import { layoutCircuit, type RunElk } from '../canvas/layout'
import { EditorContext, useEditor, useEditorActions } from './EditorContext'
import { Palette } from './Palette'
import { ResultsTable } from './ResultsTable'
import { Status } from './Status'
import { currentSolution, isAnswerCurrent, type EditorStore } from './store'
import { useMediaQuery } from './useMediaQuery'
import { useShortcuts } from './useShortcuts'

type Props = {
  readonly store: EditorStore
  readonly title: string
  /** What "Start over" goes back to. */
  readonly original: CircuitDocument
  readonly runElk: RunElk
  /** Shown when the browser will not store the draft. */
  readonly storageFailed?: boolean
}

const Workspace = ({ title, original, runElk, storageFailed = false }: Omit<Props, 'store'>) => {
  const actions = useEditorActions()
  const document = useEditor(({ history }) => history.present)
  const canUndo = useEditor(({ history }) => history.past.length > 0)
  const canRedo = useEditor(({ history }) => history.future.length > 0)
  const selection = useEditor((state) => state.selection)
  const answer = useEditor((state) => state.answer)
  const isCurrent = useEditor(isAnswerCurrent)
  const solution = useEditor(currentSolution)
  const fitRequest = useEditor((state) => state.fitRequest)
  const editable = !useMediaQuery('(max-width: 47.99rem)')
  const [tidying, setTidying] = useState<'no' | 'yes' | 'failed'>('no')
  const { screenToFlowPosition } = useReactFlow()
  const canvas = useRef<HTMLDivElement>(null)
  useShortcuts(actions, editable)

  const { components } = document.circuit
  const add = (kind: PartKind['kind']) => {
    const box = canvas.current?.getBoundingClientRect()
    actions.add(kind, box ? screenToFlowPosition({ x: box.x + box.width / 2, y: box.y + box.height / 2 }) : { x: 0, y: 0 })
  }
  const tidy = () => {
    setTidying('yes')
    layoutCircuit(runElk, document.circuit).then(
      (next) => {
        actions.replace(next)
        setTidying('no')
      },
      (error: unknown) => {
        console.error('Circuit layout failed', error)
        setTidying('failed')
      },
    )
  }

  return (
    <div className="editor" data-editable={editable}>
      <header className="toolbar">
        <a href="/" className="toolbar-home">TallCircuit</a>
        <h1>{title}</h1>
        {editable && (
          <div className="toolbar-actions" role="group" aria-label="Edit">
            <button type="button" onClick={actions.undo} disabled={!canUndo}>Undo</button>
            <button type="button" onClick={actions.redo} disabled={!canRedo}>Redo</button>
            <button type="button" onClick={actions.rotateSelection} disabled={selection.parts.length === 0}>Rotate</button>
            <button type="button" onClick={actions.deleteSelection} disabled={selection.parts.length + selection.wires.length === 0}>Delete</button>
            <button type="button" onClick={tidy} disabled={tidying === 'yes' || components.length === 0}>Tidy up</button>
            <button type="button" onClick={() => { actions.replace(original) }} disabled={document === original}>Start over</button>
          </div>
        )}
        <button type="button" className="solve" onClick={actions.solve} disabled={components.length === 0}>Solve</button>
      </header>
      {editable && <Palette onAdd={add} />}
      <main className="editor-canvas" ref={canvas}>
        <CircuitCanvas
          document={document} selection={selection} results={solution?.parts} label={`Diagram: ${title}`}
          // The circuit must not change while a new layout for it is being calculated.
          editable={editable && tidying !== 'yes'} fitRequest={fitRequest}
          onSelect={actions.select} onMove={actions.move} onConnect={actions.connect}
          onSetValue={actions.setValue} onToggleSwitch={actions.toggleSwitch}
        />
      </main>
      <aside className="side" aria-label="Parts and results">
        <Status answer={answer} isCurrent={isCurrent} isEmpty={components.length === 0} />
        {tidying === 'failed' && <p className="problems" role="alert">The circuit could not be tidied. Try again.</p>}
        {storageFailed && <p className="problems" role="alert">This browser is not keeping your changes. They will be lost when you leave the page.</p>}
        {components.length > 0 && (
          <ResultsTable
            components={components} results={solution?.parts} selected={selection.parts} editable={editable && tidying !== 'yes'}
            onSelect={(id) => { actions.select({ parts: [id], wires: [] }) }} actions={actions}
          />
        )}
        {solution && components.some(({ kind }) => kind === 'lamp') && (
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
