import { describe, expect, test } from 'vitest'
import { parseJudgment } from '../../src/services/judge.js'

describe('parseJudgment', () => {
  test('parses valid JSON and computes passed true', () => {
    const result = parseJudgment(
      JSON.stringify({
        accuracy: 5,
        relevance: 4,
        instruction_following: 3,
        reasoning: 'The output satisfies the expected answer.',
      }),
    )

    expect(result).toEqual({
      success: true,
      scores: {
        accuracy: 5,
        relevance: 4,
        instruction_following: 3,
        reasoning: 'The output satisfies the expected answer.',
      },
      passed: true,
    })
  })

  test('computes passed false when any score is below threshold', () => {
    const result = parseJudgment(
      JSON.stringify({
        accuracy: 5,
        relevance: 2,
        instruction_following: 5,
        reasoning: 'The output is not relevant enough.',
      }),
    )

    expect(result.success).toBe(true)
    expect(result.passed).toBe(false)
  })

  test('returns parseError for invalid JSON', () => {
    const result = parseJudgment('{bad json')

    expect(result.success).toBe(false)
    expect(result.passed).toBe(false)
    if (!result.success) {
      expect(result.parseError).toBeTruthy()
    }
  })

  test('returns parseError when a field is missing', () => {
    const result = parseJudgment(
      JSON.stringify({
        accuracy: 5,
        relevance: 5,
        reasoning: 'Missing instruction score.',
      }),
    )

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.parseError).toContain("Field 'instruction_following'")
    }
  })

  test('parses JSON wrapped in markdown fences', () => {
    const result = parseJudgment(`\`\`\`json
{"accuracy":4,"relevance":4,"instruction_following":4,"reasoning":"All dimensions pass."}
\`\`\``)

    expect(result.success).toBe(true)
    expect(result.passed).toBe(true)
  })

  test('parses JSON after think tags and explanatory text', () => {
    const result = parseJudgment(`<think>
The output is correct, so all dimensions should pass.
</think>
{"accuracy":4,"relevance":4,"instruction_following":4,"reasoning":"All dimensions pass."}`)

    expect(result.success).toBe(true)
    expect(result.passed).toBe(true)
  })

  test('rejects scores outside the 1 to 5 range', () => {
    const result = parseJudgment(
      JSON.stringify({
        accuracy: 6,
        relevance: 4,
        instruction_following: 4,
        reasoning: 'Accuracy is out of range.',
      }),
    )

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.parseError).toContain("Field 'accuracy'")
    }
  })
})
