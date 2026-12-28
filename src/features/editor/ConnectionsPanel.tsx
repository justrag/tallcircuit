import { useId, useState, type Ref } from 'react'
import type { ComponentId, Terminal } from '#/domain/circuit'
import type { CircuitDocument } from '#/domain/document'
import { connectionsOf, endsOf, isSameEnd, nextEnd, type End } from '#/domain/ends'

type Props = {
  readonly document: CircuitDocument
  readonly selected: readonly ComponentId[]
  readonly isDisabled: boolean
  /** The list of ends, for the shortcut that goes to it. */
  readonly ref?: Ref<HTMLSelectElement>
  readonly onSelect: (id: ComponentId) => void
  readonly onConnect: (from: Terminal, to: Terminal) => void
  readonly onDisconnect: (from: Terminal) => void
}

const list = new Intl.ListFormat('en')
const keyOf = ({ componentId, terminal }: Terminal) => `${componentId}/${terminal}`
const Options = ({ ends }: { readonly ends: readonly End[] }) => ends.map((end) => <option key={keyOf(end)} value={keyOf(end)}>{end.text}</option>)

/** Shows what is connected to what, and changes it without dragging. */
export const ConnectionsPanel = ({ document, selected, isDisabled, ref, onSelect, onConnect, onDisconnect }: Props) => {
  const id = useId()
  const [chosen, setChosen] = useState<Terminal>()
  const [target, setTarget] = useState('')
  const ends = endsOf(document)
  const part = selected.length === 1 ? selected[0] : undefined
  // Selecting another part, here or on the diagram, moves on to that part.
  const from = ends.find((end) => chosen && isSameEnd(end, chosen) && (part === undefined || end.componentId === part)) ?? nextEnd(document, part)
  if (!from) return null
  const { joined, available } = connectionsOf(document, from)
  const to = available.find((end) => keyOf(end) === target)

  const choose = (key: string) => {
    const end = ends.find((other) => keyOf(other) === key)
    if (!end) return
    setChosen(end)
    setTarget('')
    onSelect(end.componentId)
  }
  const connect = () => {
    if (!to) return
    setChosen(from)
    setTarget('')
    onConnect(from, to)
  }
  const disconnect = () => {
    if (joined.length === 0) return
    setChosen(from)
    onDisconnect(from)
  }

  return (
    <form className="connections" aria-labelledby={`${id}-heading`} onSubmit={(event) => { event.preventDefault(); connect() }}>
      <h2 id={`${id}-heading`}>Connections</h2>
      <fieldset disabled={isDisabled}>
        <label htmlFor={`${id}-from`}>End</label>
        <select id={`${id}-from`} ref={ref} value={keyOf(from)} onChange={(event) => { choose(event.target.value) }}>
          <Options ends={ends} />
        </select>
        {/* These buttons stay in place and focusable when they cannot be used, so keyboard users do not lose their place. */}
        <button type="button" aria-disabled={isDisabled || joined.length === 0} onClick={disconnect}>Disconnect</button>
        <label htmlFor={`${id}-to`}>Connect to</label>
        <select id={`${id}-to`} value={to ? target : ''} onChange={(event) => { setTarget(event.target.value) }}>
          <option value="">Choose an end</option>
          <Options ends={available} />
        </select>
        <button type="submit" aria-disabled={isDisabled || !to}>Connect</button>
      </fieldset>
      <p role="status">{from.text}: {joined.length === 0 ? 'not connected' : `connected to ${list.format(joined.map(({ text }) => text.replace(', ', ' ')))}`}.</p>
    </form>
  )
}
