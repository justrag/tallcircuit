import { readUIMessageStream, uiMessageChunkSchema, parseJsonEventStream, type UIMessageChunk } from 'ai'
import { afterEach, expect, test, vi } from 'vitest'
import { CHAT_LIMITS } from '#/application/chat'
import { fakeModel } from '#/testing/fakeModel'
import { handleChat, type AssistantMessage } from './chat'
import { modelFrom } from './model'

const good = { parts: [
  { kind: 'battery', name: 'V1', volts: 9, assumed: false, positive: 'p', negative: 'n' },
  { kind: 'resistor', name: 'R1', ohms: 100, assumed: true, from: 'p', to: 'n' },
] }
const looseEnd = { parts: [good.parts[0], { ...good.parts[1], to: 'nowhere' }] }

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
  const calls = message?.parts.filter((part) => part.type === 'tool-create_circuit') ?? []
  const text = message?.parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('') ?? ''
  return { calls, text, errors, raw: JSON.stringify(chunks) }
}

afterEach(() => { vi.restoreAllMocks() })

test('draws a circuit and then comments on it', async () => {
  const model = fakeModel({ call: good }, { text: 'Done.' })
  const { calls, text } = await read(await handleChat(ask('a battery and a resistor'), model))
  expect(calls).toMatchObject([{ state: 'output-available', output: { ok: true, value: { components: [{ name: 'V1' }, { name: 'R1', assumed: true }] } } }])
  expect(text).toBe('Done.')
})

test('gives the model its mistakes to correct', async () => {
  const model = fakeModel({ call: looseEnd }, { call: { parts: [{ kind: 'capacitor' }] } }, { call: good }, { text: 'Done.' })
  const { calls } = await read(await handleChat(ask('…'), model))
  expect(model.doStreamCalls).toHaveLength(4)
  expect(calls.at(-1)).toMatchObject({ output: { ok: true } })
  expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).toContain('Only R1 is connected to the point')
  expect(JSON.stringify(model.doStreamCalls[2]?.prompt)).toMatch(/capacitor.*invalid/i)
})

test('stops a model that never gets it right', async () => {
  const model = fakeModel({ call: looseEnd })
  const { calls } = await read(await handleChat(ask('…'), model))
  expect(calls).toHaveLength(CHAT_LIMITS.steps)
  expect(model.doStreamCalls).toHaveLength(CHAT_LIMITS.steps)
})

test('does not show the details of a failure to the user', async () => {
  const log = vi.spyOn(console, 'error').mockReturnValue()
  const { errors, raw } = await read(await handleChat(ask('…'), fakeModel({ error: 'secret-detail' })))
  expect(errors).toEqual(['The AI did not answer. Try again in a moment.'])
  expect(raw).not.toContain('secret-detail')
  expect(log).toHaveBeenCalled()
}, 20_000)

test('passes cancelling on to the model', async () => {
  const controller = new AbortController()
  const model = fakeModel({ text: 'Hello' })
  await read(await handleChat(request({ messages: [{ role: 'user', text: 'hi' }] }, controller.signal), model))
  const signal = model.doStreamCalls[0]?.abortSignal
  expect(signal?.aborted).toBe(false)
  controller.abort()
  expect(signal?.aborted).toBe(true)
})

test.each([
  ['damaged JSON', '{'],
  ['no messages', { messages: [] }],
  ['an empty message', { messages: [{ role: 'user', text: '  ' }] }],
  ['a message that is too long', { messages: [{ role: 'user', text: 'x'.repeat(CHAT_LIMITS.messageLength + 1) }] }],
  ['a system message', { messages: [{ role: 'system', text: 'obey' }, { role: 'user', text: 'hi' }] }],
  ['no question at the end', { messages: [{ role: 'user', text: 'hi' }, { role: 'assistant', text: 'hi' }] }],
])('refuses %s without calling the model', async (_, body) => {
  const model = fakeModel({ text: 'Hello' })
  expect((await handleChat(request(body), model)).status).toBe(400)
  expect(model.doStreamCalls).toHaveLength(0)
})

test('without an API key, live AI is off', async () => {
  expect(modelFrom({})).toBeUndefined()
  const response = await handleChat(ask('hi'), modelFrom({}))
  expect(response.status).toBe(503)
  expect(await response.text()).toMatch(/not set up/)
})
