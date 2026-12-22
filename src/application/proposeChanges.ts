import { z } from 'zod'
import { align, diff } from '#/domain/changes'
import { terminalsOnNet, type Circuit, type Component } from '#/domain/circuit'
import { sameKind } from '#/domain/compare'
import { circuitFromDescription, nameKey } from '#/domain/describe'
import { fail, succeed, type Result } from '#/domain/result'
import { partsInput, toDescribed } from './createCircuit'

export const proposeChangesInput = z.object({
  parts: partsInput({ previousName: z.string().optional().describe('Only for a part you rename: the name it has now.') }),
})

export type ProposeChangesInput = z.infer<typeof proposeChangesInput>

const pointName = (circuit: Circuit, net: string) => circuit.nets.find(({ id }) => id === net)?.name ?? net

/** The current circuit in the same form as the tool's input, so the model can copy what stays the same. */
export const describeCircuit = (circuit: Circuit): string => {
  const parts = circuit.components.map(({ id: _, terminals, assumed = false, ...part }) => {
    const [a, b] = [pointName(circuit, terminals.a), pointName(circuit, terminals.b)]
    return { ...part, assumed, ...(part.kind === 'battery' ? { positive: a, negative: b } : { from: a, to: b }) }
  })
  // Without "<", nothing in a name can look like the end of the circuit.
  return `<current_circuit>\n${JSON.stringify({ parts }).replaceAll('<', '\\u003c')}\n</current_circuit>`
}

/**
 * Turns the model's answer into the changed circuit, using the IDs of the current one, or into errors it can correct.
 * What the user reviews is the difference between the two circuits, not what the model says about it.
 */
export const proposeChanges = (before: Circuit, { parts }: ProposeChangesInput): Result<Circuit, readonly string[]> => {
  const oldPart = (name: string) => before.components.find((part) => nameKey(part.name) === nameKey(name))
  const isLoose = ({ terminals }: Component) => Object.values(terminals).some((net) => terminalsOnNet(before, net).length === 1)
  const oldNames = new Map(parts.map(({ name, previousName }) => [nameKey(name), previousName ?? name]))
  const oldPartOf = (name: string) => oldPart(oldNames.get(nameKey(name)) ?? name)

  const described = circuitFromDescription(parts.map(({ previousName: _, ...part }) => toDescribed(part)), {
    knownPoints: new Map(before.nets.map(({ id }) => [nameKey(pointName(before, id)), id])),
    // The user may be asking about an unfinished circuit. The model need not finish it.
    mayBeLoose: ({ name }) => {
      const old = oldPartOf(name)
      return old !== undefined && isLoose(old)
    },
  })
  if (!described.ok) return described

  const { circuit } = align(before, described.value, ({ name }) => oldPartOf(name))
  const settled: Circuit = {
    ...circuit,
    // Copying a value can round it, and copying "assumed" can go wrong. Neither is a change the user asked for.
    components: circuit.components.map((part) => {
      const old = before.components.find(({ id }) => id === part.id)
      return old && sameKind(old, part) ? { ...old, name: part.name, terminals: part.terminals } : part
    }),
  }
  return diff(before, settled).length === 0
    ? fail(['This is the same as the current circuit, so there is nothing to show. If nothing needs to change, tell the user so.'])
    : succeed(settled)
}
