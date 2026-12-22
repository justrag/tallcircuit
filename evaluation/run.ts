/** Sends every creation prompt to the real model and reports the results. This costs money, so it is run by hand. */
import { askAssistant } from '../src/adapters/assistant'
import { modelFrom } from '../src/server/model'
import { creationCases, type CreationCase } from './creation'
import { faultIn } from './grade'

const AT_ONCE = 3
const REPEATED = { id: 'series-parallel', times: 5 }

const model = modelFrom(process.env)
if (!model) {
  console.error('Set ANTHROPIC_API_KEY in .env first.')
  process.exit(1)
}

const runCase = async (item: CreationCase) => {
  const started = performance.now()
  const answer = askAssistant(model, [{ role: 'user', text: item.prompt }])
  const steps = await answer.steps
  const drawn = steps.flatMap(({ toolResults }) => toolResults.flatMap((result) => (!result.dynamic && result.output.ok ? [result.output.value] : [])))
  const text = steps.map((step) => step.text).join('\n').trim()
  const usage = await answer.usage
  return {
    id: item.id, fault: faultIn(item, { circuit: drawn.at(-1), text }), text, steps: steps.length,
    tokensIn: usage.inputTokens ?? 0, tokensOut: usage.outputTokens ?? 0, seconds: (performance.now() - started) / 1000,
  }
}

const only = process.argv[2]
const queue = creationCases
  .filter(({ id }) => only === undefined || id === only)
  .flatMap((item) => Array.from({ length: item.id === REPEATED.id ? REPEATED.times : 1 }, () => item))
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
