import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { recordings } from '#/application/recordings'
import { examples } from '#/domain/examples'
import { DescribeForm } from '#/features/chat/DescribeForm'
import '#/features/chat/chat.css'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const navigate = useNavigate()
  return (
    <main className="home">
      <h1>TallCircuit</h1>
      <p>Describe a circuit, then see every voltage, current and power.</p>
      <DescribeForm purpose="description" onSend={(description) => { void navigate({ to: '/edit', state: { description } }) }} />
      <p className="home-links"><Link to="/edit">Start with an empty circuit</Link> <Link to="/projects">Your projects</Link></p>
      <h2>Watch a recorded answer</h2>
      <p>These are real answers from the AI, recorded earlier. They work even when the AI is not available.</p>
      <ul>
        {recordings.map(({ id, title, steps: [{ prompt }] }) => (
          <li key={id}>
            <Link to="/edit" search={{ recorded: id }}>{title}</Link>
            <p>“{prompt}”</p>
          </li>
        ))}
      </ul>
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
