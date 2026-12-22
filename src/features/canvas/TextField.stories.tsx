import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within } from 'storybook/test'
import type { PartKind } from '#/domain/circuit'
import { parseValue } from '#/domain/parse'
import { TextField } from './TextField'

const meta = {
  component: TextField<PartKind>,
  title: 'Canvas/TextField',
  args: { label: 'Value of R1', text: '100 Ω', parse: (text: string) => parseValue('resistor', text), onChange: fn(), onDone: fn() },
} satisfies Meta<typeof TextField<PartKind>>
export default meta
type Story = StoryObj<typeof meta>

const type = async (canvasElement: HTMLElement, text: string) => {
  const input = within(canvasElement).getByRole('textbox', { name: 'Value of R1' })
  await userEvent.clear(input)
  await userEvent.type(input, text)
  return input
}

export const Default: Story = {}
export const ShowsWhatToType: Story = {
  args: { hint: 'Type 220 ohm or 4.7k' },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByRole('textbox', { name: 'Value of R1' })
    await userEvent.click(input)
    await expect(input).toHaveAccessibleDescription('Type 220 ohm or 4.7k')
  },
}
export const AppliesOnEnter: Story = {
  play: async ({ canvasElement, args }) => {
    await type(canvasElement, '4.7k{Enter}')
    await expect(args.onChange).toHaveBeenCalledWith({ kind: 'resistor', ohms: 4700 })
  },
}
export const ExplainsAnInvalidValue: Story = {
  play: async ({ canvasElement, args }) => {
    const input = await type(canvasElement, 'lots{Enter}')
    await expect(input).toBeInvalid()
    await expect(input).toHaveAccessibleDescription(/such as 220 ohm or 4\.7k/)
    await expect(args.onChange).not.toHaveBeenCalled()
  },
}
export const EscapeRestoresTheValue: Story = {
  play: async ({ canvasElement, args }) => {
    const input = await type(canvasElement, '5{Escape}')
    await expect(input).toHaveValue('100 Ω')
    await expect(args.onChange).not.toHaveBeenCalled()
  },
}
