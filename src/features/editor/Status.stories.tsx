import type { Meta, StoryObj } from '@storybook/react-vite'
import { circuitFrom } from '#/domain/circuit'
import { exampleDocument } from '#/testing/documents'
import { battery, resistor, toggle } from '#/testing/circuits'
import { Status } from './Status'
import { answerFor } from './store'
import './editor.css'

const meta = {
  component: Status, title: 'Editor/Status',
  args: { answer: answerFor(exampleDocument('series-parallel').circuit), isCurrent: true, isEmpty: false },
} satisfies Meta<typeof Status>
export default meta
type Story = StoryObj<typeof meta>

export const Solved: Story = {}
export const Empty: Story = { args: { answer: undefined, isEmpty: true } }
export const NotSolvedYet: Story = { args: { answer: undefined } }
export const OutOfDate: Story = { args: { isCurrent: false } }
export const ShortCircuit: Story = { args: { answer: answerFor(circuitFrom([battery('V1', 9, 'p', 'n'), toggle('S1', true, 'p', 'n')])) } }
export const LooseEnd: Story = { args: { answer: answerFor(circuitFrom([battery('V1', 9, 'p', 'n'), resistor('R1', 10, 'p', 'x')])) } }
