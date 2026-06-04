export interface CompleteParams {
  provider: string
  model: string
  systemPrompt: string
  userPrompt: string
}

export interface ProviderInfo {
  name: string
  models: readonly string[]
}

export interface JudgmentScores {
  accuracy: number
  relevance: number
  instruction_following: number
  reasoning: string
}

export type JudgmentResult =
  | { success: true; scores: JudgmentScores; passed: boolean }
  | { success: false; parseError: string; passed: false }
