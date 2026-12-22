import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within } from 'storybook/test'
import { exampleDocument } from '#/testing/documents'
import { RouterDecorator } from '#/testing/RouterDecorator'
import { HistoryView } from './HistoryView'

const meta = {
  component: HistoryView, title: 'Projects/HistoryView', decorators: [RouterDecorator], parameters: { layout: 'fullscreen' },
  args: {
    id: '1', name: 'Wheatstone bridge', current: 3, isBusy: false, error: undefined,
    revisions: [
      { number: 3, savedAt: '2026-12-22T17:04:00Z', restoredFrom: 1 },
      { number: 2, savedAt: '2026-12-22T16:50:00Z' },
      { number: 1, savedAt: '2026-12-22T16:31:00Z' },
    ],
    shown: { number: 2, document: exampleDocument('bridge') },
    hasUnsavedChanges: (): boolean => false, onRestore: fn(),
  },
} satisfies Meta<typeof HistoryView>
export default meta
type Story = StoryObj<typeof meta>

const restore = async (canvasElement: HTMLElement) => userEvent.click(await within(canvasElement).findByRole('button', { name: 'Restore version 2' }))

export const OldVersion: Story = {
  play: async ({ canvasElement, args }) => {
    await restore(canvasElement)
    await expect(args.onRestore).toHaveBeenCalledExactlyOnceWith(2)
  },
}
export const CurrentVersion: Story = { args: { shown: { number: 3, document: exampleDocument('bridge') } } }
export const UnsavedChangesAreNotLostSilently: Story = {
  args: { hasUnsavedChanges: () => true },
  play: async ({ canvasElement, args }) => {
    await restore(canvasElement)
    await expect(args.onRestore).not.toHaveBeenCalled()
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Discard them and restore' }))
    await expect(args.onRestore).toHaveBeenCalledOnce()
  },
}
export const VersionMissing: Story = { args: { shown: undefined, error: 'This version does not exist.' } }
