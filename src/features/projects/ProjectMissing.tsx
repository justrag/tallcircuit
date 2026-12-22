import './projects.css'
import { Link } from '@tanstack/react-router'
import type { ProjectError } from '#/application/projects'
import { describeError } from './useRequest'

/** Shown instead of a project that cannot be opened. */
export const ProjectMissing = ({ error = 'not-found' }: { readonly error?: ProjectError }) => (
  <main className="page">
    <Link to="/" className="page-home">TallCircuit</Link>
    <h1>This project cannot be opened</h1>
    <p>{describeError(error)}</p>
    <p><Link to="/projects">See your projects</Link></p>
  </main>
)
