import '@xyflow/react/dist/style.css'
import './canvas.css'
import {
  Background, BackgroundVariant, ConnectionLineType, ConnectionMode, getViewportForBounds, Panel, ReactFlow, useReactFlow, ViewportPortal,
  type Connection, type EdgeChange, type NodeChange,
} from '@xyflow/react'
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { ComponentId, PartKind, Terminal } from '#/domain/circuit'
import { GRID, junctionsOf, labelBox, symbolBox, type CircuitDocument } from '#/domain/document'
import { dropParts } from '#/domain/insert'
import type { Point } from '#/domain/geometry'
import { boundsOf } from '#/domain/labels'
import type { Highlights } from '#/domain/review'
import type { PartResult } from '#/domain/solve'
import { CanvasActionsContext } from './CanvasActions'
import { connectionHint } from './hint'
import { edgeTypes, nodeTypes } from './nodes'
import { toEdges, toNodes, wireId, type PartNode, type WireEdge } from './toFlow'

type Selection = { readonly parts: readonly ComponentId[]; readonly wires: readonly Terminal[] }

type Props = {
  readonly document: CircuitDocument
  readonly selection: Selection
  readonly results: ReadonlyMap<ComponentId, PartResult> | undefined
  /** Changes to point out. */
  readonly highlights?: Highlights | undefined
  readonly label: string
  readonly editable: boolean
  /** The view is fitted to the circuit again whenever this changes. */
  readonly fitRequest: number
  readonly onSelect: (selection: Selection) => void
  readonly onMove: (moves: ReadonlyMap<ComponentId, Point>) => void
  readonly onConnect: (from: Terminal, to: Terminal) => void
  readonly onSetValue: (id: ComponentId, value: PartKind) => void
  readonly onToggleSwitch: (id: ComponentId) => void
}

const ZOOM = { min: 0.3, max: 1.5 } as const
const FIT_PADDING = 0.08
/** Leaves the space at the top for the hint. */
const HINT_PADDING = { top: '80px', right: FIT_PADDING, bottom: FIT_PADDING, left: FIT_PADDING } as const

/** Applies React Flow's "selected" and "deselected" events to a list of IDs. */
const applySelection = (
  selected: readonly string[],
  changes: readonly (NodeChange<PartNode> | EdgeChange<WireEdge>)[],
): readonly string[] =>
  changes.reduce<readonly string[]>((ids, change) => {
    if (change.type !== 'select') return ids
    const others = ids.filter((id) => id !== change.id)
    return change.selected ? [...others, change.id] : others
  }, selected)

const terminalOf = (componentId: string, handle: string | null): Terminal => ({ componentId, terminal: handle === 'b' ? 'b' : 'a' })

/** Must be inside a ReactFlowProvider. */
export const CircuitCanvas = ({
  document, selection, results, highlights, label, editable, fitRequest, onSelect, onMove, onConnect, onSetValue, onToggleSwitch,
}: Props) => {
  const { setViewport, screenToFlowPosition } = useReactFlow()
  const container = useRef<HTMLDivElement>(null)
  // Positions while dragging. The document changes once, when the drag ends, so undo treats it as one step.
  const [dragged, setDragged] = useState<ReadonlyMap<ComponentId, Point>>()
  const shown = useMemo(() => (dragged ? dropParts(document, dragged) : document), [document, dragged])
  const nodes = useMemo(() => toNodes(shown, selection.parts, results, highlights), [shown, selection.parts, results, highlights])
  const edges = useMemo(() => toEdges(shown, selection.wires, highlights?.rewired), [shown, selection.wires, highlights])
  const junctions = useMemo(() => junctionsOf(shown), [shown])
  const hint = editable ? connectionHint(shown.circuit) : undefined
  const actions = useMemo(() => (editable ? { setValue: onSetValue } : null), [editable, onSetValue])

  // React Flow's own "fit view" knows only the size of the symbols, so it would cut off labels.
  const isMovedByUser = useRef(false)
  const fit = useCallback(() => {
    isMovedByUser.current = false
    const removed = Object.fromEntries((highlights?.removed ?? []).map(({ component, place }) => [`removed-${component.id}`, place]))
    const bounds = boundsOf({ ...document, placement: { ...document.placement, parts: { ...document.placement.parts, ...removed } } })
    const size = container.current?.getBoundingClientRect()
    if (bounds && size) void setViewport(getViewportForBounds(bounds, size.width, size.height, ZOOM.min, ZOOM.max, hint === undefined ? FIT_PADDING : HINT_PADDING))
  }, [document, highlights, hint, setViewport])
  // Keeps the circuit in view when the space for it changes, unless the user has chosen their own view.
  const refit = useEffectEvent(() => { if (!isMovedByUser.current) fit() })
  useEffect(() => {
    if (!container.current) return undefined
    // Waits for the next frame, because changing the layout while sizes are being reported is an error.
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(refit)
    })
    observer.observe(container.current)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [])
  const fitted = useRef(0)
  useEffect(() => {
    if (fitRequest === fitted.current) return
    fitted.current = fitRequest
    fit()
  }, [fitRequest, fit])

  // A new part goes to the nearest free place, which can be outside the view. Then the view makes room for it.
  const known = useRef(document.circuit.components)
  useEffect(() => {
    const before = new Set(known.current.map(({ id }) => id))
    const added = document.circuit.components.filter(({ id }) => !before.has(id)).flatMap(({ id }) => document.placement.parts[id] ?? [])
    known.current = document.circuit.components
    const size = container.current?.getBoundingClientRect()
    if (!size || added.length === 0) return
    const [start, end] = [screenToFlowPosition({ x: size.left, y: size.top }), screenToFlowPosition({ x: size.right, y: size.bottom })]
    const isVisible = added.flatMap((part) => [symbolBox(part), labelBox(part)])
      .every(({ x, y, width, height }) => x >= start.x && y >= start.y && x + width <= end.x && y + height <= end.y)
    if (!isVisible) fit()
  }, [document, fit, screenToFlowPosition])

  const handleNodes = (changes: NodeChange<PartNode>[]) => {
    const moves = new Map(changes.flatMap((change) => (change.type === 'position' && change.position ? [[change.id, change.position] as const] : [])))
    const isDragging = changes.some((change) => change.type === 'position' && change.dragging)
    if (isDragging) setDragged(moves)
    else if (moves.size > 0) {
      setDragged(undefined)
      const hasMoved = [...moves].some(([id, { x, y }]) => {
        const part = document.placement.parts[id]
        return part && (part.x !== x || part.y !== y)
      })
      if (hasMoved) onMove(moves)
    }
    if (changes.some(({ type }) => type === 'select')) onSelect({ ...selection, parts: applySelection(selection.parts, changes) })
  }

  const handleEdges = (changes: EdgeChange<WireEdge>[]) => {
    if (!changes.some(({ type }) => type === 'select')) return
    const ids = applySelection(selection.wires.map(wireId), changes)
    onSelect({ ...selection, wires: edges.flatMap(({ id, data }) => (data && ids.includes(id) ? [data.from] : [])) })
  }

  return (
    <CanvasActionsContext value={actions}>
      <ReactFlow
        ref={container}
        className="canvas"
        aria-label={label}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={handleNodes}
        onEdgesChange={handleEdges}
        onConnect={({ source, sourceHandle, target, targetHandle }: Connection) => {
          onConnect(terminalOf(source, sourceHandle), terminalOf(target, targetHandle))
        }}
        onNodeClick={(_, { id, data }) => {
          if (data.component.kind === 'switch') onToggleSwitch(id)
        }}
        connectionMode={ConnectionMode.Loose}
        connectionLineType={ConnectionLineType.SmoothStep}
        connectionRadius={2 * GRID}
        nodesDraggable={editable}
        nodesConnectable={editable}
        edgesFocusable={editable}
        snapToGrid
        snapGrid={[GRID, GRID]}
        deleteKeyCode={null}
        zoomOnDoubleClick={false}
        minZoom={ZOOM.min}
        onInit={fit}
        // The event is missing when the app moves the view.
        onMoveStart={(event) => { if (event) isMovedByUser.current = true }}
      >
        <Background variant={BackgroundVariant.Lines} gap={2 * GRID} />
        <ViewportPortal>
          {junctions.map(({ x, y }) => (
            <div key={`${x},${y}`} className="junction" style={{ transform: `translate(${x - 4}px, ${y - 4}px)` }} />
          ))}
        </ViewportPortal>
        {hint !== undefined && <Panel position="top-left" className="canvas-hint">{hint}</Panel>}
      </ReactFlow>
    </CanvasActionsContext>
  )
}
