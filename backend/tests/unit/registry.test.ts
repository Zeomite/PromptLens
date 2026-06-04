import { describe, expect, test, vi } from 'vitest'
import { BaseProvider } from '../../src/llm/base.provider.js'
import { LLMRegistry } from '../../src/llm/registry.js'
import type { CompleteParams } from '../../src/types/llm.types.js'

class ValidProvider extends BaseProvider {
  static response = 'completion'
  readonly completeMock = vi.fn<() => Promise<string>>().mockImplementation(() =>
    Promise.resolve(ValidProvider.response),
  )

  get name(): string {
    return 'valid'
  }

  get supportedModels(): readonly string[] {
    return ['model-a', 'model-b'] as const
  }

  complete(_params: Omit<CompleteParams, 'provider'>): Promise<string> {
    return this.completeMock()
  }
}

class EmptyNameProvider extends ValidProvider {
  get name(): string {
    return ''
  }
}

class EmptyModelsProvider extends ValidProvider {
  get supportedModels(): readonly string[] {
    return []
  }
}

class RateLimitedProvider extends BaseProvider {
  static attempts = 0

  get name(): string {
    return 'rate-limited'
  }

  get supportedModels(): readonly string[] {
    return ['model-a'] as const
  }

  complete(_params: Omit<CompleteParams, 'provider'>): Promise<string> {
    RateLimitedProvider.attempts += 1

    if (RateLimitedProvider.attempts < 3) {
      const error = new Error('429 Too Many Requests')
      Object.assign(error, { status: 429 })
      throw error
    }

    return Promise.resolve('completion after retry')
  }
}

class NonRateLimitFailingProvider extends BaseProvider {
  static attempts = 0

  get name(): string {
    return 'failing'
  }

  get supportedModels(): readonly string[] {
    return ['model-a'] as const
  }

  complete(_params: Omit<CompleteParams, 'provider'>): Promise<string> {
    NonRateLimitFailingProvider.attempts += 1
    throw new Error('provider unavailable')
  }
}

describe('LLMRegistry', () => {
  test('complete removes provider thinking tags before returning output', async () => {
    ValidProvider.response = `<think>
private reasoning
</think>
final answer`
    const registry = new LLMRegistry()
    registry.register(ValidProvider)

    await expect(
      registry.complete({
        provider: 'valid',
        model: 'model-a',
        systemPrompt: 'system',
        userPrompt: 'user',
      }),
    ).resolves.toBe('final answer')

    ValidProvider.response = 'completion'
  })

  test('registering a valid provider makes it appear in list', () => {
    const registry = new LLMRegistry()

    registry.register(ValidProvider)

    expect(registry.list()).toEqual([{ name: 'valid', models: ['model-a', 'model-b'] }])
  })

  test('registering the same provider twice throws', () => {
    const registry = new LLMRegistry()

    registry.register(ValidProvider)

    expect(() => registry.register(ValidProvider)).toThrow("Provider 'valid' is already registered")
  })

  test('provider with empty name throws on register', () => {
    const registry = new LLMRegistry()

    expect(() => registry.register(EmptyNameProvider)).toThrow(
      'EmptyNameProvider: name must be a non-empty string',
    )
  })

  test('provider with empty supportedModels throws on register', () => {
    const registry = new LLMRegistry()

    expect(() => registry.register(EmptyModelsProvider)).toThrow(
      'EmptyModelsProvider: supportedModels must be a non-empty array',
    )
  })

  test('complete with unknown provider throws a helpful message', async () => {
    const registry = new LLMRegistry()
    registry.register(ValidProvider)

    await expect(
      registry.complete({
        provider: 'missing',
        model: 'model-a',
        systemPrompt: 'system',
        userPrompt: 'user',
      }),
    ).rejects.toThrow("Unknown provider: 'missing'. Registered: valid")
  })

  test('complete with unsupported model throws with supported models listed', async () => {
    const registry = new LLMRegistry()
    registry.register(ValidProvider)

    await expect(
      registry.complete({
        provider: 'valid',
        model: 'wrong-model',
        systemPrompt: 'system',
        userPrompt: 'user',
      }),
    ).rejects.toThrow("Model 'wrong-model' not supported by 'valid'. Supported: model-a, model-b")
  })

  test('list returns provider metadata in the expected shape', () => {
    const registry = new LLMRegistry()

    registry.register(ValidProvider)

    const [provider] = registry.list()
    expect(provider).toEqual({ name: 'valid', models: ['model-a', 'model-b'] })
  })

  test('complete retries rate limit errors with exponential backoff', async () => {
    RateLimitedProvider.attempts = 0
    const registry = new LLMRegistry({ retryBaseDelayMs: 0 })
    registry.register(RateLimitedProvider)

    await expect(
      registry.complete({
        provider: 'rate-limited',
        model: 'model-a',
        systemPrompt: 'system',
        userPrompt: 'user',
      }),
    ).resolves.toBe('completion after retry')

    expect(RateLimitedProvider.attempts).toBe(3)
  })

  test('complete does not retry non-rate-limit errors', async () => {
    NonRateLimitFailingProvider.attempts = 0
    const registry = new LLMRegistry({ retryBaseDelayMs: 0 })
    registry.register(NonRateLimitFailingProvider)

    await expect(
      registry.complete({
        provider: 'failing',
        model: 'model-a',
        systemPrompt: 'system',
        userPrompt: 'user',
      }),
    ).rejects.toThrow('provider unavailable')

    expect(NonRateLimitFailingProvider.attempts).toBe(1)
  })
})
