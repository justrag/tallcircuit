import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, fn, userEvent, within } from 'storybook/test'
import type { ComponentId } from '#/domain/circuit'
import type { CircuitDocument } from '#/domain/document'
import { connect, disconnect } from '#/domain/edit'
import { exampleDocument } from '#/testing/documents'
import { ConnectionsPanel } from './ConnectionsPanel'
import './editor.css'

type PanelForProps = { start: CircuitDocument; isDisabled?: boolean; onSelect: (id: ComponentId) => void }

const PanelFor = ({ start, isDisabled = false, onSelect }: PanelForProps) => {
  const [document, setDocument] = useState(start)
  const [selected, setSelected] = useState<readonly ComponentId[]>([])
  return (
    <ConnectionsPanel
      document={document} selected={selected} isDisabled={isDisabled}
      onSelect={(id) => { setSelected([id]); onSelect(id) }}
      onConnect={(from, to) => { setDocument((present) => connect(present, from, to)) }}
      onDisconnect={(from) => { setDocument((present) => disconnect(present, from)) }}
    />
  )
}

const meta = {
  component: PanelFor, title: 'Editor/ConnectionsPanel', args: { start: exampleDocument('series-parallel'), onSelect: fn() },
  decorators: [(Story) => <div style={{ maxWidth: '27rem', padding: 16 }}><Story /></div>],
} satisfies Meta<typeof PanelFor>
export default meta
type Story = StoryObj<typeof meta>

export const Connected: Story = {}
export const Locked: Story = { args: { isDisabled: true } }

export const DisconnectsAndConnectsAgain: Story = {
  play: async ({ canvasElement, args }) => {
    const panel = within(canvasElement)
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'End' }), 'V1, + side')
    await expect(args.onSelect).toHaveBeenCalledWith('V1')
    await expect(panel.getByRole('status')).toHaveTextContent('V1, + side: connected to R1 top end.')
    const cut = panel.getByRole('button', { name: 'Disconnect' })
    await userEvent.click(cut)
    await expect(panel.getByRole('status')).toHaveTextContent('V1, + side: not connected.')
    await expect(cut).toHaveFocus()
    await userEvent.click(panel.getByRole('button', { name: 'Connect' }))
    await expect(panel.getByRole('status')).toHaveTextContent('not connected')
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'Connect to' }), 'R1, top end')
    await userEvent.click(panel.getByRole('button', { name: 'Connect' }))
    await expect(panel.getByRole('status')).toHaveTextContent('V1, + side: connected to R1 top end.')
  },
}
