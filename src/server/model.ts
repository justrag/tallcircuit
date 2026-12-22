import { createAnthropic } from '@ai-sdk/anthropic'
import type { LanguageModel } from 'ai'

const DEFAULT_MODEL = 'claude-haiku-5-5'

type Environment = Readonly<Record<string, string | undefined>>

/** The model set up by the environment. Undefined if there is no API key, which turns live AI off. */
export const modelFrom = (environment: Environment): LanguageModel | undefined => {
  const apiKey = environment['ANTHROPIC_API_KEY']
  return apiKey ? createAnthropic({ apiKey })(environment['AI_MODEL'] ?? DEFAULT_MODEL) : undefined
}
