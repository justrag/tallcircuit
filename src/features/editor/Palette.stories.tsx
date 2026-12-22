import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within } from 'storybook/test'
import { Palette } from './Palette'
import './editor.css'

const meta = { component: Palette, title: 'Editor/Palette', args: { onAdd: fn() } } satisfies Meta<typeof Palette>
export default meta

export const Default: StoryObj<typeof meta> = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Add lamp' }))
    await expect(args.onAdd).toHaveBeenCalledWith('lamp')
  },
}
