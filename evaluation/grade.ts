import type { Circuit } from '../src/domain/circuit'
import { sameCircuit } from '../src/domain/compare'
import type { CreationCase } from './creation'

export type Outcome = { readonly circuit: Circuit | undefined; readonly text: string }

/** Says what is wrong with an answer. Undefined means it is right. */
export const faultIn = ({ expected }: CreationCase, { circuit, text }: Outcome): string | undefined => {
  if (expected.kind === 'reply') {
    if (circuit) return 'drew a circuit instead of replying'
    return expected.mentions.test(text) ? undefined : `did not mention ${expected.mentions.source}`
  }
  if (!circuit) return 'drew no circuit'
  if (!expected.anyOf.some((candidate) => sameCircuit(candidate, circuit))) return 'drew a different circuit'
  const assumed = circuit.components.filter((part) => part.assumed).length
  return assumed === expected.assumed ? undefined : `marked ${assumed} values as assumed, not ${expected.assumed}`
}
