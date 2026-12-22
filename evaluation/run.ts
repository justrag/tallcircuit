/** Sends every prompt to the real model and reports the results. This costs money, so it is run by hand. */
import { writeFileSync } from 'node:fs'
import { askAssistant } from '../src/adapters/assistant'
import { modelFrom } from '../src/server/model'
import { readSettings } from '../src/server/settings'
import type { Circuit } from '../src/domain/circuit'
import { changeCases } from './changes'
import { creationCases, type CreationCase } from './creation'
import { faultIn } from './grade'

const AT_ONCE = 3
/** The two worked examples in SPEC.md have to be right every time. */
const REPEATED = { ids: ['series-parallel', 'switch-in-branch'], times: 5 }

const settings = readSettings(process.env)
const model = settings.ok ? modelFrom(settings.value.ai) : undefined
if (!model) {
  console.error('Set ANTHROPIC_API_KEY in .env first.')
  process.exit(1)
}

type Case = CreationCase & { readonly before?: Circuit }

const runCase = async (item: Case) => {
  const started = performance.now()
  const answer = askAssistant(model, { messages: [{ role: 'user', text: item.prompt }], circuit: item.before })
  const steps = await answer.steps
  const drawn = steps.flatMap(({ toolResults }) => toolResults.flatMap((result) => (!result.dynamic && result.output.ok ? [result.output.value] : [])))
  const call: unknown = steps.flatMap(({ toolCalls }) => toolCalls.map(({ input }) => input)).at(-1)
  const text = steps.map((step) => step.text).join('\n').trim()
  const usage = await answer.usage
  return {
    id: item.id, call, fault: faultIn(item, { circuit: drawn.at(-1), text }), text, steps: steps.length,
    tokensIn: usage.inputTokens ?? 0, tokensOut: usage.outputTokens ?? 0, seconds: (performance.now() - started) / 1000,
  }
}

/** One case, `changes` for the follow-up requests, or `all`. */
const only = process.argv[2] ?? 'all'
const allCases: readonly Case[] = [...creationCases, ...changeCases]
const queue = allCases
  .filter(({ id, before }) => only === 'all' || id === only || (only === 'changes' && before !== undefined))
  .flatMap((item) => Array.from({ length: REPEATED.ids.includes(item.id) ? REPEATED.times : 1 }, () => item))
const batches = Array.from({ length: Math.ceil(queue.length / AT_ONCE) }, (_, index) => queue.slice(index * AT_ONCE, (index + 1) * AT_ONCE))

const results: Awaited<ReturnType<typeof runCase>>[] = []
for (const batch of batches) {
  const done = await Promise.all(batch.map(runCase))
  results.push(...done)
  done.forEach(({ id, fault, steps, tokensIn, tokensOut, seconds, text }) => {
    console.log(`${fault === undefined ? 'pass' : 'FAIL'}  ${id}  ${steps} steps, ${tokensIn} in, ${tokensOut} out, ${seconds.toFixed(1)} s${fault === undefined ? '' : `\n      ${fault}. Reply: ${text}`}`)
  })
}
const total = (pick: (result: (typeof results)[number]) => number) => results.reduce((sum, result) => sum + pick(result), 0)
console.log(`\n${results.filter(({ fault }) => fault === undefined).length} of ${results.length} passed. Tokens: ${total((r) => r.tokensIn)} in, ${total((r) => r.tokensOut)} out.`)

// A second argument names a file for the answers, which can then be copied into the recorded tests.
const saveTo = process.argv[3]
if (saveTo) writeFileSync(saveTo, JSON.stringify(Object.fromEntries(results.map(({ id, call, text }) => [id, { call, text }])), null, 1))
