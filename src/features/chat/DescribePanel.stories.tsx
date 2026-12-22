import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within } from 'storybook/test'
import { DescribePanel } from './DescribePanel'

const meta = {
  component: DescribePanel, title: 'Chat/DescribePanel',
  args: { messages: [], status: 'idle', error: undefined, canDescribe: true, onSend: fn(), onStop: fn(), onClose: fn() },
  decorators: [(Story) => <div style={{ position: 'relative', height: '26rem' }}><Story /></div>],
} satisfies Meta<typeof DescribePanel>
export default meta
type Story = StoryObj<typeof meta>

const box = (canvasElement: HTMLElement) => within(canvasElement).getByRole('textbox')

export const Empty: Story = {}
export const EnterSends: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.type(box(canvasElement), 'a battery{Shift>}{Enter}{/Shift}and a lamp{Enter}')
    await expect(args.onSend).toHaveBeenCalledExactlyOnceWith('a battery\nand a lamp')
    await expect(box(canvasElement)).toHaveValue('')
  },
}
export const Thinking: Story = {
  args: { messages: [{ role: 'user', text: 'Two lamps in series on 12 V' }], status: 'thinking' },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Stop' }))
    await expect(args.onStop).toHaveBeenCalled()
  },
}
export const Question: Story = {
  args: { messages: [{ role: 'user', text: 'A 12 V battery and a 24 ohm lamp.' }, { role: 'assistant', text: 'What are the lamp’s rated voltage and rated power?' }] },
}
export const Failed: Story = { args: { error: 'The AI did not answer. Try again in a moment.' } }
export const MarkupIsOnlyText: Story = {
  args: { messages: [{ role: 'assistant', text: '<img src=x onerror=alert(1)> **bold** [link](javascript:alert(1))' }] },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('img')).toBeNull()
    await expect(within(canvasElement).queryByRole('link')).toBeNull()
  },
}
export const AfterDrawing: Story = {
  args: { canDescribe: false, messages: [{ role: 'user', text: 'a battery and a lamp' }, { role: 'assistant', text: 'Drawn, with a 9 V battery and a 12 V, 6 W lamp that I assumed.' }] },
  play: async ({ canvasElement, args }) => {
    await expect(within(canvasElement).queryByText('a battery and a lamp')).toBeNull()
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Close' }))
    await expect(args.onClose).toHaveBeenCalled()
  },
}
