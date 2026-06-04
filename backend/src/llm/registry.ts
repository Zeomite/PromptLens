import type { CompleteParams, ProviderInfo } from '../types/llm.types.js'
import type { BaseProvider } from './base.provider.js'
import { AnthropicProvider } from './providers/anthropic.provider.js'
import { GeminiProvider } from './providers/gemini.provider.js'
import { GroqProvider } from './providers/groq.provider.js'
import { OpenAIProvider } from './providers/openai.provider.js'
import { cleanLlmOutput } from './result-cleaner.js'

export interface LLMRegistryOptions {
  maxRetries?: number
  retryBaseDelayMs?: number
  retryMaxDelayMs?: number
}

const DEFAULT_MAX_RETRIES = 3
const DEFAULT_RETRY_BASE_DELAY_MS = 500
const DEFAULT_RETRY_MAX_DELAY_MS = 8000

function sleep(delayMs: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, delayMs)
  })
}

function readErrorField(error: unknown, field: string): unknown {
  if (typeof error !== 'object' || error === null) {
    return undefined
  }

  return (error as Record<string, unknown>)[field]
}

function isRateLimitError(error: unknown): boolean {
  const status = readErrorField(error, 'status') ?? readErrorField(error, 'statusCode')
  const code = readErrorField(error, 'code')
  const message = error instanceof Error ? error.message : String(error)
  const normalizedMessage = message.toLowerCase()

  return (
    status === 429 ||
    code === 429 ||
    code === '429' ||
    code === 'RESOURCE_EXHAUSTED' ||
    normalizedMessage.includes('429') ||
    normalizedMessage.includes('rate limit') ||
    normalizedMessage.includes('too many requests') ||
    normalizedMessage.includes('resource exhausted')
  )
}

export class LLMRegistry {
  private readonly providers = new Map<string, BaseProvider>()
  private readonly maxRetries: number
  private readonly retryBaseDelayMs: number
  private readonly retryMaxDelayMs: number

  constructor(options: LLMRegistryOptions = {}) {
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES
    this.retryBaseDelayMs = options.retryBaseDelayMs ?? DEFAULT_RETRY_BASE_DELAY_MS
    this.retryMaxDelayMs = options.retryMaxDelayMs ?? DEFAULT_RETRY_MAX_DELAY_MS
  }

  register(ProviderClass: new () => BaseProvider): void {
    const instance = new ProviderClass()

    if (!instance.name) {
      throw new Error(`${ProviderClass.name}: name must be a non-empty string`)
    }

    if (!instance.supportedModels.length) {
      throw new Error(`${ProviderClass.name}: supportedModels must be a non-empty array`)
    }

    if (this.providers.has(instance.name)) {
      throw new Error(`Provider '${instance.name}' is already registered`)
    }

    this.providers.set(instance.name, instance)
  }

  private resolve(provider: string, model: string): BaseProvider {
    const resolvedProvider = this.providers.get(provider)
    if (!resolvedProvider) {
      throw new Error(
        `Unknown provider: '${provider}'. Registered: ${[...this.providers.keys()].join(', ')}`,
      )
    }

    if (!resolvedProvider.supportedModels.includes(model)) {
      throw new Error(
        `Model '${model}' not supported by '${provider}'. Supported: ${resolvedProvider.supportedModels.join(
          ', ',
        )}`,
      )
    }

    return resolvedProvider
  }

  async complete({ provider, model, systemPrompt, userPrompt }: CompleteParams): Promise<string> {
    const resolvedProvider = this.resolve(provider, model)

    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      try {
        return cleanLlmOutput(await resolvedProvider.complete({ model, systemPrompt, userPrompt }))
      } catch (error) {
        const canRetry = attempt < this.maxRetries && isRateLimitError(error)
        if (!canRetry) {
          throw error
        }

        const delayMs = Math.min(
          this.retryBaseDelayMs * 2 ** attempt,
          this.retryMaxDelayMs,
        )
        await sleep(delayMs)
      }
    }

    throw new Error('LLM retry loop exited unexpectedly')
  }

  list(): ProviderInfo[] {
    return [...this.providers.values()].map((provider) => ({
      name: provider.name,
      models: provider.supportedModels,
    }))
  }
}

export const llmRegistry = new LLMRegistry()

llmRegistry.register(OpenAIProvider)
llmRegistry.register(AnthropicProvider)
llmRegistry.register(GeminiProvider)
llmRegistry.register(GroqProvider)
