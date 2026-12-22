import './projects.css'
import { Link, useHydrated } from '@tanstack/react-router'
import { useState } from 'react'
import { readProjectName, type ProjectId, type ProjectSummary } from '#/application/projects'
import { TextField } from '../canvas/TextField'
import { SavedTime } from './SavedTime'

type Props = {
  readonly projects: readonly ProjectSummary[]
  readonly isBusy: boolean
  readonly error: string | undefined
  readonly onRename: (id: ProjectId, name: string) => void
  readonly onDelete: (id: ProjectId) => void
}

const Row = ({ project: { id, name, revision, savedAt }, isBusy, onRename, onDelete }: Omit<Props, 'projects' | 'error'> & { readonly project: ProjectSummary }) => {
  const [mode, setMode] = useState<'show' | 'rename' | 'delete'>('show')
  const show = () => { setMode('show') }
  return (
    <li>
      <div>
        {mode === 'rename'
          ? <TextField label={`Name of ${name}`} text={name} parse={readProjectName} onChange={(next) => { onRename(id, next) }} onDone={show} autoFocus />
          : <Link to="/projects/$projectId" params={{ projectId: id }}>{name}</Link>}
        <p>Version {revision}, saved <SavedTime iso={savedAt} /></p>
      </div>
      {mode === 'delete'
        ? (
            <div role="group" aria-label={`Delete ${name}?`} className="row-actions">
              <span>Delete this project and all its versions?</span>
              <button type="button" className="danger" disabled={isBusy} onClick={() => { onDelete(id) }}>Delete</button>
              {/* Focus must go somewhere when the button that opened this disappears. Cancel is the safe choice. */}
              <button type="button" autoFocus onClick={show}>Cancel</button>
            </div>
          )
        : (
            <div className="row-actions">
              <button type="button" disabled={isBusy} onClick={() => { setMode('rename') }} aria-label={`Rename ${name}`}>Rename</button>
              <button type="button" disabled={isBusy} onClick={() => { setMode('delete') }} aria-label={`Delete ${name}`}>Delete</button>
            </div>
          )}
    </li>
  )
}

export const ProjectList = ({ projects, error, isBusy, ...actions }: Props) => {
  // Buttons sent by the server do nothing until the page has finished loading.
  const isReady = useHydrated()
  return (
    <main className="page">
      <Link to="/" className="page-home">TallCircuit</Link>
      <h1>Your projects</h1>
      {error !== undefined && <p className="problems" role="alert">{error}</p>}
      {projects.length === 0
        ? <p>You have no saved projects yet. <Link to="/">Describe a circuit</Link> or <Link to="/edit">start with an empty one</Link>, then select Save.</p>
        : (
            <>
              <ul className="page-list">{projects.map((project) => <Row key={project.id} project={project} isBusy={isBusy || !isReady} {...actions} />)}</ul>
              <p className="footnote">Your projects belong to this browser. If you clear its cookies, you cannot open them again.</p>
            </>
          )}
    </main>
  )
}
