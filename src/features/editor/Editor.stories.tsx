import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ChatTransport, UIMessageChunk } from 'ai'
import { useState } from 'react'
import { expect, fn, userEvent, waitFor, within } from 'storybook/test'
import { circuitFrom, type Circuit } from '#/domain/circuit'
import { emptyDocument, type CircuitDocument } from '#/domain/document'
import type { AssistantMessage } from '#/server/chat'
import { exampleDocument } from '#/testing/documents'
import { crowded } from '#/testing/crowded'
import { followUp } from '#/testing/followUp'
import { runElkInWorker } from '../canvas/elk'
import { Editor, type Saving } from './Editor'
import { createEditorStore } from './store'

/** Stories never call the AI. */
const transport: ChatTransport<AssistantMessage> = {
  sendMessages: fn(() => Promise.reject(new Error('AI is not set up here.'))),
  reconnectToStream: () => Promise.resolve(null),
}

type EditorForProps = { document: CircuitDocument; title: string; initialDescription?: string; saving?: Partial<Saving>; proposed?: Circuit; chat?: ChatTransport<AssistantMessage> }

const notSaved: Saving = { saved: undefined, isBusy: false, isOutdated: false, error: undefined, onSave: fn(), onSaveCopy: fn(), onDiscard: fn(), onRename: fn() }

const EditorFor = ({ document, title, initialDescription, saving, proposed, chat = transport }: EditorForProps) => {
  const [store] = useState(() => {
    const created = createEditorStore(document)
    if (proposed) created.getState().actions.propose(proposed)
    return created
  })
  return <Editor store={store} title={title} original={document} runElk={runElkInWorker} transport={chat} initialDescription={initialDescription} saving={{ ...notSaved, ...saving }} />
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
export const SendsTheDescriptionItOpensWith: Story = {
  args: { document: emptyDocument, title: 'New circuit', initialDescription: 'a battery and a lamp' },
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByRole('alert')).toHaveTextContent('AI is not set up here.')
    await expect(within(canvasElement).getByText('a battery and a lamp')).toBeVisible()
    await expect(transport.sendMessages).toHaveBeenCalledOnce()
  },
}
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

const project = { historyHref: '/projects/1/history' }

export const NothingToSave: Story = {
  args: { document: emptyDocument, title: 'New circuit' },
  play: async ({ canvasElement }) => { await expect(within(canvasElement).getByRole('button', { name: 'Save' })).toBeDisabled() },
}
const savedDocument = exampleDocument('bridge')
export const ProjectSaved: Story = {
  args: { document: savedDocument, title: 'Bridge', saving: { ...project, saved: savedDocument, onSave: fn() } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('button', { name: 'Saved' })).toBeDisabled()
    const value = canvas.getByRole('textbox', { name: 'Value of R5' })
    await userEvent.clear(value)
    await userEvent.type(value, '75{Enter}')
    await expect(canvas.getByRole('button', { name: 'Save' })).toBeEnabled()
    await userEvent.keyboard('{Control>}s{/Control}')
    await waitFor(() => expect(args.saving?.onSave).toHaveBeenCalledOnce())
    await userEvent.click(canvas.getByRole('button', { name: 'Undo' }))
    await expect(canvas.getByRole('button', { name: 'Saved' })).toBeDisabled()
  },
}
export const BeingSaved: Story = { args: { document: savedDocument, title: 'Bridge', saving: { ...project, isBusy: true } } }
export const SavedInAnotherTab: Story = {
  args: { document: savedDocument, title: 'Bridge', saving: { ...project, isOutdated: true, onSaveCopy: fn(), onDiscard: fn() } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('button', { name: 'Save' })).toBeDisabled()
    await userEvent.click(canvas.getByRole('button', { name: 'Save mine as a new project' }))
    await expect(args.saving?.onSaveCopy).toHaveBeenCalledOnce()
    await userEvent.click(canvas.getByRole('button', { name: 'Discard mine and open the newer version' }))
    await expect(args.saving?.onDiscard).toHaveBeenCalledOnce()
  },
}
export const SavingFailed: Story = {
  args: { document: savedDocument, title: 'Bridge', saving: { ...project, error: 'Projects are not available at the moment. Your unsaved changes are still in this browser.' } },
}
export const Reviewing: Story = {
  args: { document: followUp.before, title: 'Series and parallel', proposed: followUp.after },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText('was 9 V')).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Undo' })).toBeDisabled()
    await expect(canvas.getByRole('button', { name: 'Add lamp' })).toBeDisabled()
    await userEvent.click(canvas.getByRole('checkbox', { name: 'Accept changes to R3, S1' }))
    await expect(canvas.queryByText('new')).toBeNull()
    await userEvent.click(canvas.getByRole('checkbox', { name: 'Accept changes to R3, S1' }))
    await expect(canvas.getByText('new')).toBeVisible()
  },
}
export const ReviewingARemoval: Story = {
  args: { document: followUp.before, title: 'Series and parallel', proposed: circuitFrom(followUp.before.circuit.components.filter(({ name }) => name !== 'R3')) },
  play: async ({ canvasElement }) => { await expect(within(canvasElement).getByText('removed')).toBeVisible() },
}

/** Answers every message with the same suggestion. */
const suggesting: ChatTransport<AssistantMessage> = {
  sendMessages: fn(() => Promise.resolve(new ReadableStream<UIMessageChunk>({
    start: (controller) => {
      const chunks: readonly UIMessageChunk[] = [
        { type: 'start' },
        { type: 'tool-input-available', toolCallId: 'call', toolName: 'propose_changes', input: { parts: [] } },
        { type: 'tool-output-available', toolCallId: 'call', output: { ok: true, value: followUp.after } },
        { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'I suggest 12 V and a switch.' }, { type: 'text-end', id: 't' },
        { type: 'finish' },
      ]
      chunks.forEach((chunk) => { controller.enqueue(chunk) })
      controller.close()
    },
  }))),
  reconnectToStream: () => Promise.resolve(null),
}
export const AsksForAChangeAndAcceptsPartOfIt: Story = {
  args: { document: followUp.before, title: 'Series and parallel', chat: suggesting },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.type(canvas.getByRole('textbox', { name: 'Ask for a change' }), '12 V and a switch{Enter}')
    await userEvent.click(await canvas.findByRole('checkbox', { name: 'Accept changes to R3, S1' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Accept 1 of 2' }))
    await expect(canvas.getByRole('textbox', { name: 'Value of V1' })).toHaveValue('12 V')
    await expect(canvas.queryByText('S1')).toBeNull()
    // The answer stays in the conversation, but its suggestion must not open again.
    await expect(canvas.getByText('I suggest 12 V and a switch.')).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Undo' }))
    await expect(canvas.queryByRole('heading', { name: 'Suggested changes' })).toBeNull()
  },
}
export const CrowdedLabels: Story = {
  args: { document: crowded, title: 'Parts close together' },
  play: async ({ canvasElement }) => {
    await solve(canvasElement)
    const labels = [...canvasElement.querySelectorAll('.part-label')].map((label) => label.getBoundingClientRect())
    const overlaps = labels.flatMap((one, index) =>
      labels.slice(index + 1).filter((other) => one.left < other.right && other.left < one.right && one.top < other.bottom && other.top < one.bottom))
    await expect(overlaps).toHaveLength(0)
  },
}
