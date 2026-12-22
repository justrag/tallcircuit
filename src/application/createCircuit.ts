import { z } from 'zod'
import type { Circuit } from '#/domain/circuit'
import { circuitFromDescription, type DescribedPart } from '#/domain/describe'
import type { Result } from '#/domain/result'

const common = {
  name: z.string().describe('Unique short name: V1, V2 for batteries, R1 for resistors, L1 for lamps, S1 for switches. Use the name from the description if it gives one.'),
  assumed: z.boolean().describe('True if the description did not give this value and you chose it.'),
}
const ends = {
  from: z.string().describe('Name of the point at one end.'),
  to: z.string().describe('Name of the point at the other end.'),
}

/** The parts a model can send. `extra` adds fields to every part. */
export const partsInput = <Extra extends z.ZodRawShape>(extra: Extra) => z.array(
  z.union([
    z.object({
      kind: z.literal('battery'), ...common, ...extra, volts: z.number(),
      positive: z.string().describe('Name of the point at the + side.'),
      negative: z.string().describe('Name of the point at the − side.'),
    }),
    z.object({ kind: z.literal('resistor'), ...common, ...extra, ohms: z.number(), ...ends }),
    z.object({ kind: z.literal('lamp'), ...common, ...extra, ratedVolts: z.number(), ratedWatts: z.number(), ...ends }),
    z.object({ kind: z.literal('switch'), ...common, ...extra, closed: z.boolean(), ...ends }),
  ]),
)

/** What the model sends. Two parts are connected when they use the same point name. */
export const createCircuitInput = z.object({ parts: partsInput({}) })

export type CreateCircuitInput = z.infer<typeof createCircuitInput>

export const toDescribed = (part: CreateCircuitInput['parts'][number]): DescribedPart => {
  if (part.kind === 'battery') {
    const { positive, negative, ...rest } = part
    return { ...rest, a: positive, b: negative }
  }
  const { from, to, ...rest } = part
  return { ...rest, a: from, b: to }
}

/** Turns the model's answer into a circuit, or into errors it can correct. */
export const createCircuit = ({ parts }: CreateCircuitInput): Result<Circuit, readonly string[]> =>
  circuitFromDescription(parts.map(toDescribed))
