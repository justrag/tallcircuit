import { simulateReadableStream, type LanguageModel } from 'ai'
import { MockLanguageModelV4, mockValues } from 'ai/test'

export type FakeStep = { readonly call: unknown; readonly tool?: 'create_circuit' | 'propose_changes' } | { readonly text: string } | { readonly error: string }

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
}

/** A model that gives these answers in turn, then keeps repeating the last one. */
export const fakeModel = (...steps: readonly [FakeStep, ...FakeStep[]]): MockLanguageModelV4 & LanguageModel => {
  const next = mockValues<FakeStep>(...steps)
  const callId = mockValues(...Array.from({ length: 20 }, (_, index) => `call-${index}`))
  return new MockLanguageModelV4({
    doStream: () => {
      const step = next()
      if ('error' in step) return Promise.reject(new Error(step.error))
      const isCall = 'call' in step
      return Promise.resolve({
        stream: simulateReadableStream({
          chunks: [
            ...(isCall
              ? [{ type: 'tool-call' as const, toolCallId: callId(), toolName: step.tool ?? 'create_circuit', input: JSON.stringify(step.call) }]
              : [
                  { type: 'text-start' as const, id: 't' },
                  { type: 'text-delta' as const, id: 't', delta: step.text },
                  { type: 'text-end' as const, id: 't' },
                ]),
            { type: 'finish' as const, finishReason: { unified: isCall ? 'tool-calls' as const : 'stop' as const, raw: undefined }, usage },
          ],
        }),
      })
    },
  })
}
