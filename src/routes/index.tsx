import { createFileRoute } from '@tanstack/react-router'
import { examples } from '#/domain/examples'
import { CircuitCanvas } from '#/features/canvas/CircuitCanvas'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main className="gallery">
      <h1>TallCircuit</h1>
      <p>Five test circuits, positioned automatically.</p>
      <div className="gallery-grid">
        {examples.map(({ id, title, description, circuit }) => (
          <section key={id} id={id} className="gallery-item">
            <h2>{title}</h2>
            <p>{description}</p>
            <CircuitCanvas circuit={circuit} label={title} />
          </section>
        ))}
      </div>
    </main>
  )
}
