import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ChatTransport } from 'ai'
import { useState } from 'react'
import { expect, userEvent, within } from 'storybook/test'
import { emptyDocument, type CircuitDocument } from '#/domain/document'
import type { AssistantMessage } from '#/server/chat'
import { exampleDocument } from '#/testing/documents'
import { runElkInWorker } from '../canvas/elk'
import { Editor } from './Editor'
import { createEditorStore } from './store'

/** Stories never call the AI. */
const transport: ChatTransport<AssistantMessage> = {
  sendMessages: () => Promise.reject(new Error('AI is not set up here.')),
  reconnectToStream: () => Promise.resolve(null),
}

const EditorFor = ({ document, title }: { document: CircuitDocument; title: string }) => {
  const [store] = useState(() => createEditorStore(document))
  return <Editor store={store} title={title} original={document} runElk={runElkInWorker} transport={transport} />
}

const meta = {
  component: EditorFor, title: 'Editor/Editor', parameters: { layout: 'fullscreen' },
  args: { document: exampleDocument('bypass'), title: 'Two lamps and a bypass switch' },
} satisfies Meta<typeof EditorFor>
export default meta
type Story = StoryObj<typeof meta>

const solve = (canvasElement: HTMLElement) => userEvent.click(within(canvasElement).getByRole('button', { name: 'Solve' }))

export const NotSolved: Story = {}
export const Empty: Story = { args: { document: emptyDocument, title: 'New circuit' } }
export const LampsLit: Story = {
  play: async ({ canvasElement }) => {
    await solve(canvasElement)
    await expect(within(canvasElement).getAllByText('25% glow')).toHaveLength(2)
  },
}
export const SwitchChangesTheLamps: Story = {
  play: async ({ canvasElement }) => {
    await solve(canvasElement)
    await userEvent.click(within(canvasElement).getByRole('switch', { name: 'S1 closed' }))
    await expect(await within(canvasElement).findByText('100% glow')).toBeVisible()
    await expect(within(canvasElement).getByText('off')).toBeVisible()
  },
}
export const OutOfDateAfterAnEdit: Story = {
  play: async ({ canvasElement }) => {
    await solve(canvasElement)
    const input = within(canvasElement).getByRole('textbox', { name: 'Value of V1' })
    await userEvent.clear(input)
    await userEvent.type(input, '24{Enter}')
    await expect(within(canvasElement).getByText(/circuit has changed/)).toBeVisible()
    await expect(within(canvasElement).queryByText('25% glow')).toBeNull()
  },
}
export const Overloaded: Story = {
  play: async (context) => {
    await OutOfDateAfterAnEdit.play?.(context)
    await userEvent.click(within(context.canvasElement).getByRole('switch', { name: 'S1 closed' }))
    await solve(context.canvasElement)
    await expect(within(context.canvasElement).getByText('400%, over its rating')).toBeVisible()
  },
}
export const Bridge: Story = {
  args: { document: exampleDocument('bridge'), title: 'Bridge' },
  play: async ({ canvasElement }) => { await solve(canvasElement) },
}
export const Chalkboard: Story = { ...SwitchChangesTheLamps, globals: { theme: 'dark' } }
