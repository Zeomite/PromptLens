import OpenAI from 'openai'
import { env } from '../../config/env.js'
import type { CompleteParams } from '../../types/llm.types.js'
import { BaseProvider } from '../base.provider.js'

export class OpenAIProvider extends BaseProvider {
  private client: OpenAI | undefined

  get name(): string {
    return 'openai'
  }

  get supportedModels(): readonly string[] {
    return ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo'] as const
  }

  private getClient(): OpenAI {
    if (!env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is required to use the openai provider')
    }

    this.client ??= new OpenAI({ apiKey: env.OPENAI_API_KEY })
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
      throw new Error('OpenAI returned an empty response')
    }

    return content
  }
}
