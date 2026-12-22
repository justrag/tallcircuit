import type { Meta, StoryObj } from '@storybook/react-vite'
import { PartSymbol } from './PartSymbol'

const meta = { component: PartSymbol, title: 'Canvas/PartSymbol', args: { part: { kind: 'resistor', ohms: 100 } } } satisfies Meta<typeof PartSymbol>
export default meta
type Story = StoryObj<typeof meta>

export const Battery: Story = { args: { part: { kind: 'battery', volts: 9 } } }
export const Resistor: Story = {}
export const OpenSwitch: Story = { args: { part: { kind: 'switch', closed: false } } }
export const ClosedSwitch: Story = { args: { part: { kind: 'switch', closed: true } } }
export const LampBrightness: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 24 }}>
      {[0, 0.25, 0.5, 1].map((glow) => <PartSymbol key={glow} part={{ kind: 'lamp', ratedVolts: 12, ratedWatts: 6 }} glow={glow} />)}
    </div>
  ),
}
export const RotatedWithCurrent: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
      {([0, 90, 180, 270] as const).map((rotation) => <PartSymbol key={rotation} part={{ kind: 'battery', volts: 9 }} rotation={rotation} current="b-to-a" />)}
    </div>
  ),
}
