import { BaseEdge, Handle, type EdgeProps, type NodeProps } from '@xyflow/react'
import { useState } from 'react'
import { symbolSize } from '#/domain/document'
import { describeValue, formatQuantity } from '#/domain/format'
import { toSvgPath } from '#/domain/geometry'
import { parseValue, TYPING_EXAMPLES } from '#/domain/parse'
import { glowOf } from '#/domain/solve'
import { useCanvasActions } from './CanvasActions'
import { MarkIcon } from './MarkIcon'
import { PartSymbol } from './PartSymbol'
import { TextField } from './TextField'
import { handleSide, type PartNode, type WireEdge } from './toFlow'

const percent = (fraction: number) => `${Number((fraction * 100).toPrecision(3))}%`

const Part = ({ data: { component, rotation, result, loose, mark }, selected }: NodeProps<PartNode>) => {
  const actions = useCanvasActions()
  const [editing, setEditing] = useState(false)
  const glow = result && glowOf(component, result)
  const overloaded = glow !== undefined && glow > 1 + 1e-9
  const flow = !result || result.amps === 0 ? undefined : result.amps > 0 ? 'a-to-b' : 'b-to-a'
  const canType = actions !== null && component.kind !== 'switch'

  return (
    <div className="part" style={symbolSize({ x: 0, y: 0, rotation })} data-selected={selected} data-upright={rotation % 180 === 0} data-mark={mark?.kind}>
      {glow !== undefined && <div className="glow" style={{ opacity: Math.min(glow, 1) }} />}
      <PartSymbol part={component} rotation={rotation} glow={Math.min(glow ?? 0, 1)} current={flow} />
      <div className="part-label" onDoubleClick={canType ? () => { setEditing(true) } : undefined}>
        <span className="part-name">{component.name}</span>
        {editing && actions ? (
          <TextField
            autoFocus
            label={`Value of ${component.name}`}
            text={describeValue(component)} hint={`Type ${TYPING_EXAMPLES[component.kind]}`}
            parse={(text) => parseValue(component.kind, text)}
            onChange={(value) => { actions.setValue(component.id, value) }}
            onDone={() => { setEditing(false) }}
          />
        ) : (
          <span className="part-value">{describeValue(component)}</span>
        )}
        {mark && <span className="part-mark"><MarkIcon kind={mark.kind} />{mark.text}</span>}
        {result && glow === undefined && <span className="part-result">{formatQuantity(Math.abs(result.amps), 'A', 3)}</span>}
        {glow !== undefined && (
          <span className="part-result" data-overloaded={overloaded}>
            {glow === 0 ? 'off' : overloaded ? `${percent(glow)}, over its rating` : `${percent(glow)} glow`}
          </span>
        )}
      </div>
      {(['a', 'b'] as const).map((terminal) => (
        <Handle key={terminal} id={terminal} className="terminal" data-loose={loose.includes(terminal)} type="source" position={handleSide(rotation, terminal)} />
      ))}
    </div>
  )
}

const Wire = ({ data }: EdgeProps<WireEdge>) => <BaseEdge path={toSvgPath(data?.points ?? [])} interactionWidth={16} />

// Defined once: React Flow remounts everything if these objects change between renders.
export const nodeTypes = { part: Part }
export const edgeTypes = { wire: Wire }
