import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within } from 'storybook/test'
import { RouterDecorator } from '#/testing/RouterDecorator'
import { AccountPanel } from './AccountPanel'
import { ProjectList } from './ProjectList'

const meta = {
  component: ProjectList, title: 'Projects/ProjectList', decorators: [RouterDecorator], parameters: { layout: 'fullscreen' },
  args: {
    projects: [
      { id: '1', name: 'Wheatstone bridge', revision: 4, savedAt: '2026-12-22T17:04:00Z' },
      { id: '2', name: 'Two lamps and a bypass switch', revision: 1, savedAt: '2026-12-20T09:30:00Z' },
    ],
    isBusy: false, error: undefined, account: <AccountPanel account={{ name: undefined, providers: [] }} isBusy={false} error={undefined} onSignIn={fn()} onSignOut={fn()} />, onRename: fn(), onDelete: fn(),
  },
} satisfies Meta<typeof ProjectList>
export default meta
type Story = StoryObj<typeof meta>

export const Projects: Story = {}
export const None: Story = { args: { projects: [] } }
export const LongName: Story = { args: { projects: [{ id: '1', name: 'W'.repeat(80), revision: 12, savedAt: '2026-12-22T17:04:00Z' }] } }
export const NotAvailable: Story = { args: { projects: [], error: 'Projects are not available at the moment. Your unsaved changes are still in this browser.' } }
export const Renaming: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole('button', { name: 'Rename Wheatstone bridge' }))
    const name = canvas.getByRole('textbox', { name: 'Name of Wheatstone bridge' })
    await expect(name).toHaveFocus()
    await userEvent.clear(name)
    await userEvent.type(name, 'My bridge{Enter}')
    await expect(args.onRename).toHaveBeenCalledExactlyOnceWith('1', 'My bridge')
  },
}
export const DeletingAsksFirst: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole('button', { name: 'Delete Wheatstone bridge' }))
    await expect(args.onDelete).not.toHaveBeenCalled()
    await expect(canvas.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await userEvent.click(canvas.getByRole('button', { name: 'Delete' }))
    await expect(args.onDelete).toHaveBeenCalledExactlyOnceWith('1')
  },
}
