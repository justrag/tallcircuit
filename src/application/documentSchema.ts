import { z } from 'zod'
import type { Circuit } from '#/domain/circuit'
import type { CircuitDocument } from '#/domain/document'
import { updateWires } from '#/domain/routing'
import { validate } from '#/domain/validate'

/** IDs and names from outside. Control characters are refused because the database cannot store all of them. */
const text = z.string().min(1).max(100).regex(/^\P{C}+$/u)

const terminal = z.enum(['a', 'b'])
const point = z.object({ x: z.number(), y: z.number() })
const common = { id: text, name: text, terminals: z.object({ a: text, b: text }), assumed: z.boolean().optional() }

const component = z.discriminatedUnion('kind', [
  z.object({ ...common, kind: z.literal('battery'), volts: z.number() }),
  z.object({ ...common, kind: z.literal('resistor'), ohms: z.number() }),
  z.object({ ...common, kind: z.literal('lamp'), ratedVolts: z.number(), ratedWatts: z.number() }),
  z.object({ ...common, kind: z.literal('switch'), closed: z.boolean() }),
])

const circuitSchema = z.object({
  schemaVersion: z.literal(1),
  components: z.array(component),
  nets: z.array(z.object({ id: text, name: text.optional() })),
})

const documentSchema = z.object({
  circuit: circuitSchema,
  placement: z.object({
    parts: z.record(text, point.extend({ rotation: z.literal([0, 90, 180, 270]) })),
    wires: z.record(text, z.array(z.object({
      from: z.object({ componentId: text, terminal }),
      points: z.array(point),
    }))),
  }),
})

/** Checks a circuit that was received without its drawing. */
export const checkCircuit = (data: unknown): Circuit | undefined => {
  const { success, data: circuit } = circuitSchema.safeParse(data)
  return success && validate(circuit).length === 0 ? circuit : undefined
}

/**
 * Checks stored or received data. Returns undefined unless it is a complete, valid document.
 * Too many parts is allowed: the user must be able to reopen such a circuit and make it smaller.
 */
export const checkDocument = (data: unknown): CircuitDocument | undefined => {
  const { success, data: document } = documentSchema.safeParse(data)
  if (!success) return undefined
  const allPlaced = document.circuit.components.every(({ id }) => Object.hasOwn(document.placement.parts, id))
  const isUsable = validate(document.circuit).every(({ kind }) => kind === 'too-many-parts')
  return allPlaced && isUsable ? document : undefined
}

/** Like checkDocument, and also redraws any wires that do not fit the circuit. */
export const readDocument = (data: unknown): CircuitDocument | undefined => {
  const document = checkDocument(data)
  return document && updateWires(document)
}
