import { describe, expect, test } from 'vitest'
import { env } from '../../src/config/env.js'
import { AnthropicProvider } from '../../src/llm/providers/anthropic.provider.js'
import { GeminiProvider } from '../../src/llm/providers/gemini.provider.js'
import { GroqProvider } from '../../src/llm/providers/groq.provider.js'
import { OpenAIProvider } from '../../src/llm/providers/openai.provider.js'

describe('provider API key configuration', () => {
  test('constructing providers does not require API keys at startup', () => {
    expect(() => new OpenAIProvider()).not.toThrow()
    expect(() => new AnthropicProvider()).not.toThrow()
    expect(() => new GeminiProvider()).not.toThrow()
    expect(() => new GroqProvider()).not.toThrow()
  })

  test('OpenAI completion fails with a clear error when its key is missing', async () => {
    const originalKey = env.OPENAI_API_KEY
    env.OPENAI_API_KEY = undefined
    const provider = new OpenAIProvider()

    try {
      await expect(
        provider.complete({
          model: 'gpt-4o-mini',
          systemPrompt: 'system',
          userPrompt: 'user',
        }),
      ).rejects.toThrow('OPENAI_API_KEY is required to use the openai provider')
    } finally {
      env.OPENAI_API_KEY = originalKey
    }
  })

  test('Anthropic completion fails with a clear error when its key is missing', async () => {
    const originalKey = env.ANTHROPIC_API_KEY
    env.ANTHROPIC_API_KEY = undefined
    const provider = new AnthropicProvider()

    try {
      await expect(
        provider.complete({
          model: 'claude-sonnet-4-20250514',
          systemPrompt: 'system',
          userPrompt: 'user',
        }),
      ).rejects.toThrow('ANTHROPIC_API_KEY is required to use the anthropic provider')
    } finally {
      env.ANTHROPIC_API_KEY = originalKey
    }
  })

  test('Gemini completion fails with a clear error when its key is missing', async () => {
    const originalKey = env.GEMINI_API_KEY
    env.GEMINI_API_KEY = undefined
    const provider = new GeminiProvider()

    try {
      await expect(
        provider.complete({
          model: 'gemini-2.5-flash',
          systemPrompt: 'system',
          userPrompt: 'user',
        }),
      ).rejects.toThrow('GEMINI_API_KEY is required to use the gemini provider')
    } finally {
      env.GEMINI_API_KEY = originalKey
    }
  })

  test('Groq completion fails with a clear error when its key is missing', async () => {
    const originalKey = env.GROQ_API_KEY
    env.GROQ_API_KEY = undefined
    const provider = new GroqProvider()

    try {
      await expect(
        provider.complete({
          model: 'llama-3.1-8b-instant',
          systemPrompt: 'system',
          userPrompt: 'user',
        }),
      ).rejects.toThrow('GROQ_API_KEY is required to use the groq provider')
    } finally {
      env.GROQ_API_KEY = originalKey
    }
  })
})
