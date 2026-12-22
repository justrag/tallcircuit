import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, fn, userEvent, within } from 'storybook/test'
import { startReview, toggleDecision } from '#/domain/review'
import { followUp } from '#/testing/followUp'
import { ReviewPanel } from './ReviewPanel'

const ReviewOf = ({ onAccept, onCancel }: { onAccept: () => void; onCancel: () => void }) => {
  const [review, setReview] = useState(() => startReview(followUp.before, followUp.after))
  return <ReviewPanel review={review} onToggle={(index) => { setReview(toggleDecision(review, index)) }} onAccept={onAccept} onCancel={onCancel} />
}

const meta = {
  component: ReviewOf, title: 'Review/ReviewPanel', args: { onAccept: fn(), onCancel: fn() },
  decorators: [(Story) => <div style={{ maxWidth: '27rem', padding: '1rem' }}><Story /></div>],
} satisfies Meta<typeof ReviewOf>
export default meta
type Story = StoryObj<typeof meta>

export const TwoDecisions: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('heading', { name: 'Suggested changes' })).toHaveFocus()
    await expect(canvas.getByRole('checkbox', { name: 'Accept changes to V1' })).toHaveAccessibleDescription(/9 V → 12 V/)
  },
}
export const ByKeyboard: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await userEvent.tab()
    await userEvent.keyboard(' ')
    await expect(canvas.getByRole('button', { name: 'Accept 1 of 2' })).toBeEnabled()
    await userEvent.tab()
    await userEvent.keyboard(' ')
    await expect(canvas.getByRole('button', { name: 'Accept 0 of 2' })).toBeDisabled()
    await userEvent.keyboard(' ')
    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    await expect(args.onAccept).toHaveBeenCalledOnce()
  },
}
