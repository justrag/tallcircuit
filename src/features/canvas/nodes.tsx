import { BaseEdge, Handle, Position, type EdgeProps, type NodeProps } from '@xyflow/react'
import { describeValue } from '#/domain/format'
import { toSvgPath } from './geometry'
import { PART } from './layout'
import { PartSymbol } from './PartSymbol'
import type { PartNode, WireEdge } from './toFlow'

const Terminals = ({ left }: { left: number }) => (
  <>
    <Handle className="terminal" type="target" position={Position.Top} style={{ left }} isConnectable={false} />
    <Handle className="terminal" type="source" position={Position.Bottom} style={{ left }} isConnectable={false} />
  </>
)

const Part = ({ data: { component, flipped } }: NodeProps<PartNode>) => (
  <div className="part">
    <PartSymbol part={component} flipped={flipped} />
    <div className="part-label">
      <span className="part-name">{component.name}</span>
      <span className="part-value">{describeValue(component)}</span>
    </div>
    <Terminals left={PART.terminalX} />
  </div>
)

const Net = () => <Terminals left={0} />
const Junction = () => <div className="junction" />

const Wire = ({ data }: EdgeProps<WireEdge>) => (
  <BaseEdge path={toSvgPath(data?.points ?? [])} interactionWidth={0} />
)

// Defined once: React Flow remounts everything if these objects change between renders.
export const nodeTypes = { part: Part, net: Net, junction: Junction }
export const edgeTypes = { wire: Wire }
