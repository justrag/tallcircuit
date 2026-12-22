import './projects.css'
import { ClientOnly, Link, useHydrated } from '@tanstack/react-router'
import { ReactFlowProvider } from '@xyflow/react'
import { useMemo, useState } from 'react'
import type { ProjectId, RevisionSummary } from '#/application/projects'
import type { CircuitDocument } from '#/domain/document'
import { compareVersions, type Highlights } from '#/domain/review'
import { CircuitCanvas } from '../canvas/CircuitCanvas'
import { ChangeItem } from '../review/ChangeItem'
import { SavedTime } from './SavedTime'

type Version = { readonly number: number; readonly document: CircuitDocument }

type Props = {
  readonly id: ProjectId
  readonly name: string
  readonly current: number
  readonly revisions: readonly RevisionSummary[]
  readonly shown: Version | undefined
  /** A second version, to compare with the one shown. */
  readonly compared?: Version | undefined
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

const Diagram = ({ document, label, highlights }: { readonly document: CircuitDocument; readonly label: string; readonly highlights?: Highlights }) => (
  <div className="history-canvas">
    <ClientOnly>
      <ReactFlowProvider key={label}>
        <CircuitCanvas
          document={document} selection={NOTHING} results={undefined} highlights={highlights} label={label} editable={false} fitRequest={0}
          onSelect={ignore} onMove={ignore} onConnect={ignore} onSetValue={ignore} onToggleSwitch={ignore}
        />
      </ReactFlowProvider>
    </ClientOnly>
  </div>
)

/** What changed from the older of two versions to the newer, whichever was opened first. */
const Compare = ({ id, name, shown, compared }: { readonly id: ProjectId; readonly name: string; readonly shown: Version; readonly compared: Version }) => {
  const [older, newer] = shown.number < compared.number ? [shown, compared] : [compared, shown]
  const { texts, highlights } = useMemo(() => compareVersions(older.document, newer.document), [older.document, newer.document])
  return (
    <section aria-labelledby="comparison">
      <h2 id="comparison">Changes from version {older.number} to version {newer.number}</h2>
      <Diagram document={newer.document} highlights={highlights} label={`Diagram: version ${newer.number} of ${name}, with changes since version ${older.number}`} />
      {texts.length === 0
        ? <p>The parts, values and connections are the same. Only positions can differ.</p>
        : <ul className="page-list">{texts.map((text, index) => <li key={index}><ChangeItem text={text} /></li>)}</ul>}
      <p><Link to="/projects/$projectId/history" params={{ projectId: id }} search={{ version: shown.number }} resetScroll={false}>Stop comparing</Link></p>
    </section>
  )
}

export const HistoryView = ({ id, name, current, revisions, shown, compared, error, ...restore }: Props) => (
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
            {shown && number !== shown.number && (
              <Link
                to="/projects/$projectId/history" params={{ projectId: id }} search={{ version: shown.number, compare: number }}
                resetScroll={false} aria-label={`Compare version ${number} with version ${shown.number}`} aria-current={compared?.number === number ? 'true' : undefined}
              >
                Compare
              </Link>
            )}
          </li>
        ))}
      </ol>
      {shown && compared && <Compare id={id} name={name} shown={shown} compared={compared} />}
      {shown && !compared && (
        <section aria-label={`Version ${shown.number}`}>
          <Diagram document={shown.document} label={`Diagram: version ${shown.number} of ${name}`} />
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
