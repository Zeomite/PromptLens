import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'

describe('provider routes', () => {
  test('GET /providers includes Gemini and Groq models', async () => {
    const app = await buildApp()

    const response = await app.inject({
      method: 'GET',
      url: '/providers',
    })

    await app.close()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(
      expect.arrayContaining([
        {
          name: 'gemini',
          models: ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.0-flash'],
        },
        {
          name: 'groq',
          models: [
            'llama-3.1-8b-instant',
            'llama-3.3-70b-versatile',
            'qwen/qwen3-32b',
            'openai/gpt-oss-20b',
            'openai/gpt-oss-120b',
          ],
        },
      ]),
    )
  })
})
