import type { JudgmentResult, JudgmentScores } from '../types/llm.types.js'
import { cleanJsonLikeOutput } from '../llm/result-cleaner.js'

export const JUDGE_RUBRIC = `
You are an impartial evaluator. Score the actual output from 1 to 5 on:
- accuracy: Is it factually correct and complete relative to the expected output?
- relevance: Does it directly address what was asked?
- instruction_following: Does it match the format, structure, and constraints of the expected output?

A score of 3 or above on ALL dimensions = passed.

Return ONLY valid JSON, no preamble, no markdown backticks:
{"accuracy": X, "relevance": X, "instruction_following": X, "reasoning": "one sentence"}
`.trim()

export function buildJudgePrompt(
  input: string,
  expectedOutput: string,
  actualOutput: string,
): string {
  return `INPUT:\n${input}\n\nEXPECTED OUTPUT:\n${expectedOutput}\n\nACTUAL OUTPUT:\n${actualOutput}`
}

const judgeResponseSchema = {
  accuracy: (value: unknown): value is number =>
    typeof value === 'number' && value >= 1 && value <= 5,
  relevance: (value: unknown): value is number =>
    typeof value === 'number' && value >= 1 && value <= 5,
  instruction_following: (value: unknown): value is number =>
    typeof value === 'number' && value >= 1 && value <= 5,
  reasoning: (value: unknown): value is string => typeof value === 'string' && value.length > 0,
}

export function parseJudgment(raw: string): JudgmentResult {
  try {
    const parsed: unknown = JSON.parse(cleanJsonLikeOutput(raw))

    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error('Response is not an object')
    }

    const obj = parsed as Record<string, unknown>

    for (const [key, validate] of Object.entries(judgeResponseSchema)) {
      if (!validate(obj[key])) {
        throw new Error(`Field '${key}' failed validation: got ${JSON.stringify(obj[key])}`)
      }
    }

    const scores: JudgmentScores = {
      accuracy: obj['accuracy'] as number,
      relevance: obj['relevance'] as number,
      instruction_following: obj['instruction_following'] as number,
      reasoning: obj['reasoning'] as string,
    }

    const passed =
      scores.accuracy >= 3 && scores.relevance >= 3 && scores.instruction_following >= 3

    return { success: true, scores, passed }
  } catch (error) {
    return {
      success: false,
      parseError: error instanceof Error ? error.message : String(error),
      passed: false,
    }
  }
}
