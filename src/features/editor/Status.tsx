import { formatQuantity } from '#/domain/format'
import { describeNotice, describeProblem } from '#/domain/problems'
import type { EditorState } from './store'

type Props = { readonly answer: EditorState['answer']; readonly isCurrent: boolean; readonly isEmpty: boolean }

const Message = ({ answer, isCurrent, isEmpty }: Props) => {
  if (isEmpty) return <p>Add a battery and some parts, then drag between their ends to connect them.</p>
  if (!answer) return <p>Select Solve to calculate every voltage, current and power.</p>
  if (!isCurrent) return <p>The circuit has changed. Select Solve to update the results.</p>
  if (!answer.result.ok)
    return <ul className="problems">{answer.result.error.map((problem) => <li key={describeProblem(problem)}>{describeProblem(problem)}</li>)}</ul>

  const { totalResistance, notices } = answer.result.value
  return (
    <>
      {totalResistance === undefined ? <p>Solved.</p> : (
        <p>
          Total resistance: <strong>{typeof totalResistance === 'number' ? formatQuantity(totalResistance, 'Ω') : totalResistance}</strong>
        </p>
      )}
      {notices.length > 0 && <ul>{notices.map((notice) => <li key={describeNotice(notice)}>{describeNotice(notice)}</li>)}</ul>}
    </>
  )
}

export const Status = (props: Props) => <div className="status" role="status"><Message {...props} /></div>
