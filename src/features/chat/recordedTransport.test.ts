import type { ChatTransport } from 'ai'
import { expect, test, vi } from 'vitest'
import { createCircuit } from '#/application/createCircuit'
import { nextStep, recordings } from '#/application/recordings'
import { diff } from '#/domain/changes'
import type { Circuit } from '#/domain/circuit'
import type { AssistantMessage } from '#/server/chat'
import { withRecording } from './recordedTransport'

const recording = recordings.find(({ id }) => id === 'change')
if (!recording) throw new Error('The recording is missing.')
const [first, second] = recording.steps

const send = async (text: string, circuit?: Circuit) => {
  const live = { sendMessages: vi.fn(() => Promise.resolve(new ReadableStream())), reconnectToStream: vi.fn() } satisfies ChatTransport<AssistantMessage>
  const stream = await withRecording(live, recording).sendMessages({
    trigger: 'submit-message', chatId: 'c', messageId: undefined, abortSignal: undefined, body: { circuit },
    messages: [{ id: 'm', role: 'user', parts: [{ type: 'text', text }] }],
  })
  if (live.sendMessages.mock.calls.length > 0) return 'live'
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  return chunks
}
const drawn = createCircuit(first.call)
if (!drawn.ok) throw new Error('The recorded circuit is wrong.')

test('plays the recorded circuit, then the change to it', async () => {
  expect(await send(first.prompt)).toContainEqual(expect.objectContaining({ type: 'tool-output-available', output: expect.objectContaining({ ok: true }) as unknown }))
  expect(nextStep(recording, drawn.value)).toBe(second)
  const chunks = await send(second?.prompt ?? '', drawn.value)
  const output = chunks === 'live' ? undefined : chunks.find((chunk) => chunk.type === 'tool-output-available')?.output as ReturnType<typeof createCircuit> | undefined
  if (!output?.ok) throw new Error('No change was proposed.')
  // The battery, the new switch, and the end of the resistor that moves to it. Nothing else.
  expect(diff(drawn.value, output.value).map(({ kind }) => kind).toSorted()).toMatchInlineSnapshot(`
    [
      "add",
      "rewire",
      "update",
    ]
  `)
})

test('everything the recording does not have goes to the AI', async () => {
  expect(await send('A different circuit')).toBe('live')
  const changed = { ...drawn.value, components: drawn.value.components.map((part) => (part.kind === 'battery' ? { ...part, volts: 5 } : part)) }
  expect(nextStep(recording, changed)).toBeUndefined()
  expect(await send(second?.prompt ?? '', changed)).toBe('live')
})
