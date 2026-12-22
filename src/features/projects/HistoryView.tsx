import './projects.css'
import { ClientOnly, Link, useHydrated } from '@tanstack/react-router'
import { ReactFlowProvider } from '@xyflow/react'
import { useState } from 'react'
import type { ProjectId, RevisionSummary } from '#/application/projects'
import type { CircuitDocument } from '#/domain/document'
import { CircuitCanvas } from '../canvas/CircuitCanvas'
import { SavedTime } from './SavedTime'

type Props = {
  readonly id: ProjectId
  readonly name: string
  readonly current: number
  readonly revisions: readonly RevisionSummary[]
  readonly shown: { readonly number: number; readonly document: CircuitDocument } | undefined
  readonly isBusy: boolean
  readonly error: string | undefined
  /** Checked when Restore is selected, because the server cannot know about changes in this browser. */
  readonly hasUnsavedChanges: () => boolean
  readonly onRestore: (number: number) => void
}

const NOTHING = { parts: [], wires: [] }
const ignore = () => undefined

const Restore = ({ number, isBusy, hasUnsavedChanges, onRestore }: Pick<Props, 'isBusy' | 'hasUnsavedChanges' | 'onRestore'> & { readonly number: number }) => {
  const [isAsking, setIsAsking] = useState(false)
  // The button sent by the server does nothing until the page has finished loading.
  const isReady = useHydrated()
  if (!isAsking) {
    return (
      <button type="button" disabled={isBusy || !isReady} onClick={() => { if (hasUnsavedChanges()) setIsAsking(true); else onRestore(number) }}>
        Restore version {number}
      </button>
    )
  }
  return (
    <div role="group" aria-label="Unsaved changes" className="row-actions">
      <span>You have unsaved changes to this project. Restoring will discard them.</span>
      <button type="button" className="danger" disabled={isBusy} onClick={() => { onRestore(number) }}>Discard them and restore</button>
      <button type="button" autoFocus onClick={() => { setIsAsking(false) }}>Cancel</button>
    </div>
  )
}

export const HistoryView = ({ id, name, current, revisions, shown, error, ...restore }: Props) => (
  <main className="page history">
    <Link to="/projects/$projectId" params={{ projectId: id }} className="page-home">Back to the editor</Link>
    <h1>History of {name}</h1>
    {error !== undefined && <p className="problems" role="alert">{error}</p>}
    <div className="history-columns">
      <ol className="page-list" reversed>
        {revisions.map(({ number, savedAt, restoredFrom }) => (
          <li key={number}>
            <div>
              <Link
                to="/projects/$projectId/history" params={{ projectId: id }} search={{ version: number }}
                resetScroll={false} aria-current={shown?.number === number ? 'true' : undefined}
              >
                Version {number}
              </Link>
              <p>
                <SavedTime iso={savedAt} />
                {restoredFrom !== undefined && `, restored from version ${restoredFrom}`}
                {number === current && ', current'}
              </p>
            </div>
          </li>
        ))}
      </ol>
      {shown && (
        <section aria-label={`Version ${shown.number}`}>
          <div className="history-canvas">
            <ClientOnly>
              <ReactFlowProvider key={shown.number}>
                <CircuitCanvas
                  document={shown.document} selection={NOTHING} results={undefined} label={`Diagram: version ${shown.number} of ${name}`}
                  editable={false} fitRequest={0}
                  onSelect={ignore} onMove={ignore} onConnect={ignore} onSetValue={ignore} onToggleSwitch={ignore}
                />
              </ReactFlowProvider>
            </ClientOnly>
          </div>
          {shown.number === current
            ? <p>This is the current version.</p>
            : (
                <>
                  <Restore key={shown.number} number={shown.number} {...restore} />
                  <p className="footnote">This adds a new version. Nothing in the history is lost.</p>
                </>
              )}
        </section>
      )}
    </div>
  </main>
)
