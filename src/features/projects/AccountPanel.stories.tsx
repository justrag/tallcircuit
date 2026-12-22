import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within } from 'storybook/test'
import { AccountPanel } from './AccountPanel'

const meta = {
  component: AccountPanel, title: 'Projects/AccountPanel',
  args: { account: { name: undefined, providers: ['github', 'google'] }, isBusy: false, error: undefined, onSignIn: fn(), onSignOut: fn() },
} satisfies Meta<typeof AccountPanel>
export default meta
type Story = StoryObj<typeof meta>

export const Guest: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Sign in with GitHub' }))
    await expect(args.onSignIn).toHaveBeenCalledExactlyOnceWith('github')
  },
}
export const SignInNotSetUp: Story = {
  args: { account: { name: undefined, providers: [] } },
  play: async ({ canvasElement }) => { await expect(within(canvasElement).queryByRole('button')).toBeNull() },
}
export const SignedIn: Story = {
  args: { account: { name: 'Ada Lovelace', providers: ['github', 'google'] } },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Sign out' }))
    await expect(args.onSignOut).toHaveBeenCalledOnce()
  },
}
export const Failed: Story = { args: { error: 'You were not signed in. Your projects are unchanged. You can try again.' } }
