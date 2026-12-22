import { createAnthropic } from '@ai-sdk/anthropic'
import type { LanguageModel } from 'ai'
import type { Settings } from './settings'

/** Undefined if there is no API key, which turns live AI off. */
export const modelFrom = (ai: Settings['ai']): LanguageModel | undefined =>
  ai && createAnthropic({ apiKey: ai.apiKey })(ai.model)
