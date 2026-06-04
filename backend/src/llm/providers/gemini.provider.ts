import { GoogleGenAI } from '@google/genai'
import { env } from '../../config/env.js'
import type { CompleteParams } from '../../types/llm.types.js'
import { BaseProvider } from '../base.provider.js'

export class GeminiProvider extends BaseProvider {
  private client: GoogleGenAI | undefined

  get name(): string {
    return 'gemini'
  }

  get supportedModels(): readonly string[] {
    return ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.0-flash'] as const
  }

  private getClient(): GoogleGenAI {
    if (!env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY is required to use the gemini provider')
    }

    this.client ??= new GoogleGenAI({ apiKey: env.GEMINI_API_KEY })
    return this.client
  }

  async complete({
    model,
    systemPrompt,
    userPrompt,
  }: Omit<CompleteParams, 'provider'>): Promise<string> {
    const response = await this.getClient().models.generateContent({
      model,
      contents: userPrompt,
      config: {
        systemInstruction: systemPrompt,
      },
    })

    if (!response.text) {
      throw new Error('Gemini returned an empty response')
    }

    return response.text
  }
}
