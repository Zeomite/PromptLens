import Anthropic from '@anthropic-ai/sdk'
import { env } from '../../config/env.js'
import type { CompleteParams } from '../../types/llm.types.js'
import { BaseProvider } from '../base.provider.js'

export class AnthropicProvider extends BaseProvider {
  private client: Anthropic | undefined

  get name(): string {
    return 'anthropic'
  }

  get supportedModels(): readonly string[] {
    return ['claude-sonnet-4-20250514', 'claude-haiku-4-5-20251001'] as const
  }

  private getClient(): Anthropic {
    if (!env.ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY is required to use the anthropic provider')
    }

    this.client ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY })
    return this.client
  }

  async complete({
    model,
    systemPrompt,
    userPrompt,
  }: Omit<CompleteParams, 'provider'>): Promise<string> {
    const response = await this.getClient().messages.create({
      model,
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    })

    const block = response.content[0]
    if (!block || block.type !== 'text') {
      throw new Error('Anthropic returned no text block')
    }

    return block.text
  }
}
