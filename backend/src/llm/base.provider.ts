import type { CompleteParams } from '../types/llm.types.js'

export abstract class BaseProvider {
  abstract get name(): string

  abstract get supportedModels(): readonly string[]

  abstract complete(params: Omit<CompleteParams, 'provider'>): Promise<string>
}
