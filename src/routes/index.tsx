import { createFileRoute, Link } from '@tanstack/react-router'
import { examples } from '#/domain/examples'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main className="home">
      <h1>TallCircuit</h1>
      <p>Draw a circuit, then see every voltage, current and power.</p>
      <Link to="/edit" className="home-new">Start with an empty circuit</Link>
      <h2>Or open an example</h2>
      <ul>
        {examples.map(({ id, title, description }) => (
          <li key={id}>
            <Link to="/edit" search={{ example: id }}>{title}</Link>
            <p>{description}</p>
          </li>
        ))}
      </ul>
      <p className="footnote">TallCircuit is for learning. Do not use it to design real equipment.</p>
    </main>
  )
}
