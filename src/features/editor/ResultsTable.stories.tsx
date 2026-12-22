import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within } from 'storybook/test'
import type { Circuit } from '#/domain/circuit'
import { solve } from '#/domain/solve'
import { exampleDocument } from '#/testing/documents'
import { ResultsTable } from './ResultsTable'
import './editor.css'

const resultsOf = (circuit: Circuit) => {
  const result = solve(circuit)
  return result.ok ? result.value.parts : undefined
}
const { circuit } = exampleDocument('series-parallel')
const lamps = exampleDocument('bypass').circuit

const meta = {
  component: ResultsTable,
  title: 'Editor/ResultsTable',
  args: {
    components: circuit.components, results: resultsOf(circuit), selected: ['R2'], editable: true, onSelect: fn(),
    actions: { setValue: fn(), rename: fn(), toggleSwitch: fn() },
  },
  decorators: [(Story) => <div style={{ maxWidth: '26rem', padding: 16 }}><Story /></div>],
} satisfies Meta<typeof ResultsTable>
export default meta
type Story = StoryObj<typeof meta>

const partNames = (canvasElement: HTMLElement) =>
  within(canvasElement).getAllByRole('textbox', { name: /^Name of/ }).map((input) => (input instanceof HTMLInputElement ? input.value : ''))

export const Solved: Story = {}
export const NotSolved: Story = { args: { results: undefined } }
export const ReadOnly: Story = { args: { editable: false } }
export const LampsAndSwitch: Story = {
  args: { components: lamps.components, results: resultsOf(lamps), selected: [] },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('switch', { name: 'S1 closed' }))
    await expect(args.actions.toggleSwitch).toHaveBeenCalledWith('S1')
  },
}
export const Sorts: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Current' }))
    await expect(within(canvasElement).getByRole('columnheader', { name: 'Current' })).toHaveAttribute('aria-sort', 'descending')
    await expect(partNames(canvasElement).slice(-2)).toEqual(['R2', 'R3'])
  },
}
export const RefusesADuplicateName: Story = {
  play: async ({ canvasElement, args }) => {
    const input = within(canvasElement).getByRole('textbox', { name: 'Name of R1' })
    await userEvent.clear(input)
    await userEvent.type(input, 'R2{Enter}')
    await expect(input).toHaveAccessibleDescription('Another part is already called R2.')
    await expect(args.actions.rename).not.toHaveBeenCalled()
  },
}
