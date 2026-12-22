import { circuitFrom } from '#/domain/circuit'
import type { CircuitDocument } from '#/domain/document'
import { updateWires } from '#/domain/routing'
import { battery, lamp, resistor, toggle } from './circuits'

/** A circuit arranged by hand, where the usual places of two labels are the same. */
export const crowded: CircuitDocument = updateWires({
  circuit: circuitFrom([
    battery('V1', 30, 'p', 'n'), lamp('L1', 220, 60, 'p', 'n'), resistor('R3', 200, 'p', 'x'), toggle('S1', true, 'x', 'q'),
    resistor('R1', 20, 'q', 'm'), resistor('R2', 20, 'q', 'm'), resistor('R4', 200, 'n', 'm'),
  ]),
  placement: {
    parts: {
      V1: { x: 0, y: 0, rotation: 0 }, L1: { x: 156, y: 0, rotation: 0 }, R3: { x: 240, y: -60, rotation: 270 }, S1: { x: 312, y: -96, rotation: 0 },
      R1: { x: 324, y: 0, rotation: 0 }, R2: { x: 480, y: 0, rotation: 0 }, R4: { x: 240, y: 60, rotation: 270 },
    },
    wires: {},
  },
})
