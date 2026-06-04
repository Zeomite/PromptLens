import OpenAI from 'openai'
import { env } from '../../config/env.js'
import type { CompleteParams } from '../../types/llm.types.js'
import { BaseProvider } from '../base.provider.js'

export class GroqProvider extends BaseProvider {
  private client: OpenAI | undefined

  get name(): string {
    return 'groq'
  }

  get supportedModels(): readonly string[] {
    return [
      'llama-3.1-8b-instant',
      'llama-3.3-70b-versatile',
      'qwen/qwen3-32b',
      'openai/gpt-oss-20b',
      'openai/gpt-oss-120b',
    ] as const
  }

  private getClient(): OpenAI {
    if (!env.GROQ_API_KEY) {
      throw new Error('GROQ_API_KEY is required to use the groq provider')
    }

    this.client ??= new OpenAI({
      apiKey: env.GROQ_API_KEY,
      baseURL: 'https://api.groq.com/openai/v1',
    })
    return this.client
  }

  async complete({
    model,
    systemPrompt,
    userPrompt,
  }: Omit<CompleteParams, 'provider'>): Promise<string> {
    const response = await this.getClient().chat.completions.create({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    })

    const content = response.choices[0]?.message.content
    if (!content) {
      throw new Error('Groq returned an empty response')
    }

    return content
  }
}
