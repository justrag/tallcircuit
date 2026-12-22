import { z } from 'zod'
import type { CircuitDocument } from '#/domain/document'
import { updateWires } from '#/domain/routing'
import { validate } from '#/domain/validate'

const terminal = z.enum(['a', 'b'])
const point = z.object({ x: z.number(), y: z.number() })
const common = { id: z.string(), name: z.string(), terminals: z.object({ a: z.string(), b: z.string() }), assumed: z.boolean().optional() }

const component = z.discriminatedUnion('kind', [
  z.object({ ...common, kind: z.literal('battery'), volts: z.number() }),
  z.object({ ...common, kind: z.literal('resistor'), ohms: z.number() }),
  z.object({ ...common, kind: z.literal('lamp'), ratedVolts: z.number(), ratedWatts: z.number() }),
  z.object({ ...common, kind: z.literal('switch'), closed: z.boolean() }),
])

const documentSchema = z.object({
  circuit: z.object({
    schemaVersion: z.literal(1),
    components: z.array(component),
    nets: z.array(z.object({ id: z.string(), name: z.string().optional() })),
  }),
  placement: z.object({
    parts: z.record(z.string(), point.extend({ rotation: z.literal([0, 90, 180, 270]) })),
    wires: z.record(z.string(), z.array(z.object({
      from: z.object({ componentId: z.string(), terminal }),
      points: z.array(point),
    }))),
  }),
})

/**
 * Checks stored or received data. Returns undefined unless it is a complete, valid document.
 * Too many parts is allowed: the user must be able to reopen such a circuit and make it smaller.
 */
export const readDocument = (data: unknown): CircuitDocument | undefined => {
  const { success, data: document } = documentSchema.safeParse(data)
  if (!success) return undefined
  const allPlaced = document.circuit.components.every(({ id }) => Object.hasOwn(document.placement.parts, id))
  const isUsable = validate(document.circuit).every(({ kind }) => kind === 'too-many-parts')
  return allPlaced && isUsable ? updateWires(document) : undefined
}
