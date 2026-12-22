import '@xyflow/react/dist/style.css'
import './canvas.css'
import { ReactFlow } from '@xyflow/react'
import { useEffect, useState } from 'react'
import type { Circuit } from '#/domain/circuit'
import { runElkInWorker } from './elk'
import { layoutCircuit } from './layout'
import { edgeTypes, nodeTypes } from './nodes'
import { toFlow } from './toFlow'

type State =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly flow: ReturnType<typeof toFlow> }

const useFlow = (circuit: Circuit): State => {
  const [state, setState] = useState<State>({ status: 'loading' })
  useEffect(() => {
    let current = true
    const show = (next: State) => {
      if (current) setState(next)
    }
    layoutCircuit(runElkInWorker, circuit).then(
      (layout) => show({ status: 'ready', flow: toFlow(layout) }),
      (error: unknown) => {
        console.error('Circuit layout failed', error)
        show({ status: 'failed' })
      },
    )
    return () => {
      current = false
    }
  }, [circuit])
  return state
}

export const CircuitCanvas = ({ circuit, label }: { circuit: Circuit; label: string }) => {
  const state = useFlow(circuit)
  if (state.status === 'failed')
    return <p className="canvas canvas-message" role="alert">The circuit could not be drawn. Reload the page to try again.</p>
  if (state.status === 'loading') return <p className="canvas canvas-message">Drawing the circuit…</p>
  return (
    <div className="canvas" data-ready>
      <ReactFlow
        aria-label={label}
        nodes={state.flow.nodes}
        edges={state.flow.edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        edgesFocusable={false}
        preventScrolling={false}
        zoomOnScroll={false}
        fitView
        fitViewOptions={{ padding: 0.12, maxZoom: 1.25 }}
      />
    </div>
  )
}
