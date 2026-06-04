import { describe, expect, test } from 'vitest'
import { cleanLlmOutput, extractJsonObject } from '../../src/llm/result-cleaner.js'

describe('cleanLlmOutput', () => {
  test('removes a leading think block and returns the final answer', () => {
    const result = cleanLlmOutput(`<think>
Reason through the problem privately.
</think>

billing | high`)

    expect(result).toBe('billing | high')
  })

  test('removes multiple think blocks', () => {
    const result = cleanLlmOutput(`<think>first hidden thought</think>
<think>second hidden thought</think>
final answer`)

    expect(result).toBe('final answer')
  })

  test('leaves normal responses unchanged except outer whitespace', () => {
    expect(cleanLlmOutput('  normal answer  ')).toBe('normal answer')
  })
})

describe('extractJsonObject', () => {
  test('extracts the first complete JSON object after reasoning text', () => {
    const result = extractJsonObject(`<think>hidden</think>
Here is the result:
{"accuracy":4,"relevance":5,"instruction_following":4,"reasoning":"Works."}
extra text`)

    expect(result).toBe(
      '{"accuracy":4,"relevance":5,"instruction_following":4,"reasoning":"Works."}',
    )
  })
})
