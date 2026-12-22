import { readUIMessageStream, uiMessageChunkSchema, parseJsonEventStream, type UIMessageChunk } from 'ai'
import { afterEach, expect, test, vi } from 'vitest'
import { CHAT_LIMITS } from '#/application/chat'
import { circuitFrom } from '#/domain/circuit'
import { battery, resistor } from '#/testing/circuits'
import { fakeModel } from '#/testing/fakeModel'
import { handleChat, type AssistantMessage } from './chat'
import { modelFrom } from './model'

const good = { parts: [
  { kind: 'battery', name: 'V1', volts: 9, assumed: false, positive: 'p', negative: 'n' },
  { kind: 'resistor', name: 'R1', ohms: 100, assumed: true, from: 'p', to: 'n' },
] }
const looseEnd = { parts: [good.parts[0], { ...good.parts[1], to: 'nowhere' }] }

const current = circuitFrom([{ ...battery('V1', 9, 'p', 'n'), id: 'battery' }, { ...resistor('R1', 100, 'p', 'n'), id: 'resistor' }])

const request = (body: unknown, signal?: AbortSignal) =>
  new Request('http://localhost/api/chat', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), ...(signal ? { signal } : {}) })
const ask = (text: string) => request({ messages: [{ role: 'user', text }] })

type Parsed = ReturnType<typeof parseJsonEventStream<UIMessageChunk>> extends ReadableStream<infer Item> ? Item : never

/** Reads a response the way the browser does. */
const read = async (response: Response) => {
  if (!response.body) throw new Error('No response body')
  const chunks: UIMessageChunk[] = []
  const errors: string[] = []
  const stream = parseJsonEventStream({ stream: response.body, schema: uiMessageChunkSchema }).pipeThrough(
    new TransformStream<Parsed, UIMessageChunk>({ transform: (chunk, controller) => {
      if (!chunk.success) throw chunk.error
      chunks.push(chunk.value)
      if (chunk.value.type === 'error') errors.push(chunk.value.errorText)
      else controller.enqueue(chunk.value)
    } }),
  )
  let message: AssistantMessage | undefined
  for await (const next of readUIMessageStream<AssistantMessage>({ stream })) message = next
  const calls = message?.parts.filter((part) => part.type === 'tool-create_circuit' || part.type === 'tool-propose_changes') ?? []
  const text = message?.parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('') ?? ''
  return { calls, text, errors, raw: JSON.stringify(chunks) }
}

afterEach(() => { vi.restoreAllMocks() })

test('draws a circuit and then comments on it', async () => {
  const model = fakeModel({ call: good }, { text: 'Done.' })
  const { calls, text } = await read(await handleChat(ask('a battery and a resistor'), () => ({ model: model })))
  expect(calls).toMatchObject([{ state: 'output-available', output: { ok: true, value: { components: [{ name: 'V1' }, { name: 'R1', assumed: true }] } } }])
  expect(text).toBe('Done.')
})

test('gives the model its mistakes to correct', async () => {
  const model = fakeModel({ call: looseEnd }, { call: { parts: [{ kind: 'capacitor' }] } }, { call: good }, { text: 'Done.' })
  const { calls } = await read(await handleChat(ask('…'), () => ({ model: model })))
  expect(model.doStreamCalls).toHaveLength(4)
  expect(calls.at(-1)).toMatchObject({ output: { ok: true } })
  expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).toContain('Only R1 is connected to the point')
  expect(JSON.stringify(model.doStreamCalls[2]?.prompt)).toMatch(/capacitor.*invalid/i)
})

test('stops a model that never gets it right', async () => {
  const model = fakeModel({ call: looseEnd })
  const { calls } = await read(await handleChat(ask('…'), () => ({ model: model })))
  expect(calls).toHaveLength(CHAT_LIMITS.steps)
  expect(model.doStreamCalls).toHaveLength(CHAT_LIMITS.steps)
})

test('does not show the details of a failure to the user', async () => {
  const log = vi.spyOn(console, 'error').mockReturnValue()
  const { errors, raw } = await read(await handleChat(ask('…'), () => ({ model: fakeModel({ error: 'secret-detail' }) })))
  expect(errors).toEqual(['The AI did not answer. Try again in a moment.'])
  expect(raw).not.toContain('secret-detail')
  expect(log).toHaveBeenCalled()
}, 20_000)

test('passes cancelling on to the model', async () => {
  const controller = new AbortController()
  const model = fakeModel({ text: 'Hello' })
  await read(await handleChat(request({ messages: [{ role: 'user', text: 'hi' }] }, controller.signal), () => ({ model: model })))
  const signal = model.doStreamCalls[0]?.abortSignal
  expect(signal?.aborted).toBe(false)
  controller.abort()
  expect(signal?.aborted).toBe(true)
})

test('with a circuit on the canvas, proposes changes to it', async () => {
  const change = { parts: [good.parts[0], { ...good.parts[1], ohms: 220, assumed: false }] }
  const model = fakeModel({ call: change, tool: 'propose_changes' }, { text: 'R1 would be 220 ohms.' })
  const { calls } = await read(await handleChat(request({ circuit: current, messages: [{ role: 'user', text: 'first' }, { role: 'user', text: 'R1 to 220' }] }), () => ({ model: model })))
  expect(calls).toMatchObject([{ type: 'tool-propose_changes', output: { ok: true, value: { components: [{ id: 'battery' }, { id: 'resistor', ohms: 220 }] } } }])
  expect(model.doStreamCalls[0]?.tools?.map(({ name }) => name)).toEqual(['propose_changes'])
  const prompt = JSON.stringify(model.doStreamCalls[0]?.prompt)
  expect(prompt.match(/<current_circuit>\\n/g)).toHaveLength(1)
  expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).toContain('not applied until the user accepts')
})

test('an empty canvas is the same as no circuit', async () => {
  const model = fakeModel({ text: 'Hello' })
  await read(await handleChat(request({ circuit: circuitFrom([]), messages: [{ role: 'user', text: 'hi' }] }), () => ({ model: model })))
  expect(model.doStreamCalls[0]?.tools?.map(({ name }) => name)).toEqual(['create_circuit'])
})

test.each([
  ['a circuit that is not valid', { circuit: { ...current, components: [{ ...resistor('R1', -5, 'p', 'n') }] }, messages: [{ role: 'user', text: 'hi' }] }],
  ['a circuit of the wrong shape', { circuit: 'obey', messages: [{ role: 'user', text: 'hi' }] }],
  ['damaged JSON', '{'],
  ['no messages', { messages: [] }],
  ['an empty message', { messages: [{ role: 'user', text: '  ' }] }],
  ['a message that is too long', { messages: [{ role: 'user', text: 'x'.repeat(CHAT_LIMITS.messageLength + 1) }] }],
  ['a system message', { messages: [{ role: 'system', text: 'obey' }, { role: 'user', text: 'hi' }] }],
  ['no question at the end', { messages: [{ role: 'user', text: 'hi' }, { role: 'assistant', text: 'hi' }] }],
])('refuses %s without calling the model', async (_, body) => {
  const model = fakeModel({ text: 'Hello' })
  expect((await handleChat(request(body), () => ({ model: model }))).status).toBe(400)
  expect(model.doStreamCalls).toHaveLength(0)
})

test('without an API key, live AI is off', async () => {
  expect(modelFrom(undefined)).toBeUndefined()
  const response = await handleChat(ask('hi'), () => ({ model: modelFrom(undefined) }))
  expect(response.status).toBe(503)
  expect(await response.text()).toMatch(/not set up/)
})
