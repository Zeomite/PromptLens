import { describe, expect, test, vi } from 'vitest'
import {
  improvePrompt,
  parseImprovedPrompt,
  type PromptImproverComplete,
} from '../../src/services/prompt-improver.js'

describe('parseImprovedPrompt', () => {
  test('parses an improved prompt JSON response', () => {
    const result = parseImprovedPrompt(
      JSON.stringify({
        system_prompt: 'Be precise and concise.',
        user_prompt_template: 'Answer this request: {{input}}',
        reasoning: 'Made the instruction more general and direct.',
      }),
    )

    expect(result).toEqual({
      system_prompt: 'Be precise and concise.',
      user_prompt_template: 'Answer this request: {{input}}',
      reasoning: 'Made the instruction more general and direct.',
    })
  })

  test('rejects improved prompt templates without input placeholder', () => {
    expect(() =>
      parseImprovedPrompt(
        JSON.stringify({
          system_prompt: 'Be precise.',
          user_prompt_template: 'Answer directly.',
          reasoning: 'Removed placeholder accidentally.',
        }),
      ),
    ).toThrow('user_prompt_template must contain {{input}} placeholder')
  })

  test('parses JSON after a reasoning preamble', () => {
    const result = parseImprovedPrompt(`<think>
I should produce the requested shape.
</think>
${JSON.stringify({
  system_prompt: 'Be precise.',
  user_prompt_template: 'Answer: {{input}}',
  reasoning: 'Kept the prompt concise.',
})}`)

    expect(result).toEqual({
      system_prompt: 'Be precise.',
      user_prompt_template: 'Answer: {{input}}',
      reasoning: 'Kept the prompt concise.',
    })
  })
})

describe('improvePrompt', () => {
  test('stops after the first iteration when all test cases pass', async () => {
    const complete = vi.fn<PromptImproverComplete>(({ systemPrompt }) => {
      if (systemPrompt.includes('impartial evaluator')) {
        return Promise.resolve(
          JSON.stringify({
            accuracy: 5,
            relevance: 5,
            instruction_following: 5,
            reasoning: 'The output passes.',
          }),
        )
      }

      return Promise.resolve('actual output')
    })

    const result = await improvePrompt(
      {
        system_prompt: 'Answer well.',
        user_prompt_template: 'Answer: {{input}}',
        test_cases: [{ id: 'case-1', input: 'What is A?', expected_output: 'A is a letter.' }],
        generator_provider: 'openai',
        generator_model: 'gpt-4o-mini',
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
        max_iterations: 3,
      },
      complete,
    )

    expect(result.status).toBe('passed')
    expect(result.iterations).toHaveLength(1)
    expect(result.iterations[0]?.case_results[0]).toMatchObject({
      test_case_id: 'case-1',
      case_number: 1,
      input: 'What is A?',
    })
    expect(complete).toHaveBeenCalledTimes(3)
  })

  test('improves a failing prompt and reruns the next iteration', async () => {
    let judgeCalls = 0
    const complete = vi.fn<PromptImproverComplete>(({ systemPrompt }) => {
      if (systemPrompt.includes('impartial evaluator')) {
        judgeCalls += 1
        return Promise.resolve(
          JSON.stringify({
            accuracy: judgeCalls === 1 ? 2 : 5,
            relevance: 5,
            instruction_following: 5,
            reasoning: judgeCalls === 1 ? 'Missing key detail.' : 'Now complete.',
          }),
        )
      }

      if (systemPrompt.includes('Prompt improvement strategist')) {
        return Promise.resolve(
          JSON.stringify({
            system_prompt: 'Answer completely and include key details.',
            user_prompt_template: 'Answer the request clearly: {{input}}',
            reasoning: 'Generalized the missing-detail failure into a broader instruction.',
          }),
        )
      }

      return Promise.resolve(judgeCalls === 0 ? 'weak output' : 'better output')
    })
    const onProgress = vi.fn()

    const result = await improvePrompt(
      {
        system_prompt: 'Answer well.',
        user_prompt_template: 'Answer: {{input}}',
        test_cases: [{ input: 'What is A?', expected_output: 'A is a letter.' }],
        generator_provider: 'openai',
        generator_model: 'gpt-4o-mini',
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
        max_iterations: 3,
      },
      complete,
      onProgress,
    )

    expect(result.status).toBe('passed')
    expect(result.iterations).toHaveLength(2)
    expect(result.final_prompt).toEqual({
      system_prompt: 'Answer completely and include key details.',
      user_prompt_template: 'Answer the request clearly: {{input}}',
    })
    expect(result.iterations[0]?.improvement_reasoning).toContain('Generalized')
  })

  test('compresses a passing prompt and accepts it when tests still pass', async () => {
    const complete = vi.fn<PromptImproverComplete>(({ systemPrompt }) => {
      if (systemPrompt.includes('impartial evaluator')) {
        return Promise.resolve(
          JSON.stringify({
            accuracy: 5,
            relevance: 5,
            instruction_following: 5,
            reasoning: 'The output preserves the expected behavior.',
          }),
        )
      }

      if (systemPrompt.includes('Prompt compression strategist')) {
        return Promise.resolve(
          JSON.stringify({
            system_prompt: 'Answer accurately.',
            user_prompt_template: '{{input}}',
            reasoning: 'Removed redundant wording while preserving behavior.',
          }),
        )
      }

      return Promise.resolve('A is a letter.')
    })

    const result = await improvePrompt(
      {
        system_prompt:
          'You are a careful assistant. You should answer the user accurately and clearly.',
        user_prompt_template: 'Please answer the following user request clearly: {{input}}',
        test_cases: [{ id: 'case-1', input: 'What is A?', expected_output: 'A is a letter.' }],
        generator_provider: 'openai',
        generator_model: 'gpt-4o-mini',
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
        max_iterations: 3,
      },
      complete,
    )

    expect(result.status).toBe('passed')
    expect(result.final_prompt).toEqual({
      system_prompt: 'Answer accurately.',
      user_prompt_template: '{{input}}',
    })
    expect(result.compression_attempt?.passed).toBe(true)
    expect(result.token_optimization.accepted).toBe(true)
    expect(result.token_optimization.compression_attempted).toBe(true)
    expect(result.token_optimization.tokens_saved).toBeGreaterThan(0)
    expect(result.token_optimization.final.total_tokens).toBeLessThan(
      result.token_optimization.original.total_tokens,
    )
  })

  test('keeps the last passing prompt when compressed prompt fails validation', async () => {
    let judgeCalls = 0
    const complete = vi.fn<PromptImproverComplete>(({ systemPrompt }) => {
      if (systemPrompt.includes('impartial evaluator')) {
        judgeCalls += 1
        return Promise.resolve(
          JSON.stringify({
            accuracy: judgeCalls === 1 ? 5 : 2,
            relevance: 5,
            instruction_following: 5,
            reasoning:
              judgeCalls === 1
                ? 'The original prompt passes.'
                : 'The compressed prompt dropped required detail.',
          }),
        )
      }

      if (systemPrompt.includes('Prompt compression strategist')) {
        return Promise.resolve(
          JSON.stringify({
            system_prompt: 'Answer.',
            user_prompt_template: '{{input}}',
            reasoning: 'Shortened too aggressively.',
          }),
        )
      }

      return Promise.resolve(judgeCalls === 0 ? 'A is a letter.' : 'A.')
    })

    const result = await improvePrompt(
      {
        system_prompt: 'Answer accurately and include the full expected detail.',
        user_prompt_template: 'Answer this request with required detail: {{input}}',
        test_cases: [{ id: 'case-1', input: 'What is A?', expected_output: 'A is a letter.' }],
        generator_provider: 'openai',
        generator_model: 'gpt-4o-mini',
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
        max_iterations: 3,
      },
      complete,
    )

    expect(result.status).toBe('passed')
    expect(result.final_prompt).toEqual({
      system_prompt: 'Answer accurately and include the full expected detail.',
      user_prompt_template: 'Answer this request with required detail: {{input}}',
    })
    expect(result.compression_attempt?.passed).toBe(false)
    expect(result.token_optimization.accepted).toBe(false)
    expect(result.token_optimization.compression_attempted).toBe(true)
    expect(result.token_optimization.tokens_saved).toBe(0)
    expect(result.token_optimization.final).toEqual(result.token_optimization.passing)
  })

  test('reports invalid improved prompt JSON back to optimizer and continues with repaired prompt', async () => {
    let judgeCalls = 0
    let optimizerCalls = 0
    const complete = vi.fn<PromptImproverComplete>(({ systemPrompt }) => {
      if (systemPrompt.includes('impartial evaluator')) {
        judgeCalls += 1
        return Promise.resolve(
          JSON.stringify({
            accuracy: judgeCalls === 1 ? 2 : 5,
            relevance: 5,
            instruction_following: 5,
            reasoning: judgeCalls === 1 ? 'Missing key detail.' : 'Now complete.',
          }),
        )
      }

      if (systemPrompt.includes('Prompt improvement strategist')) {
        optimizerCalls += 1

        if (optimizerCalls === 1) {
          return Promise.resolve(
            '{"system_prompt":"Bad newline","user_prompt_template":"Answer:\n{{input}}","reasoning":"invalid"}',
          )
        }

        return Promise.resolve(
          JSON.stringify({
            system_prompt: 'Answer completely and include key details.',
            user_prompt_template: 'Answer the request clearly: {{input}}',
            reasoning: 'Fixed the invalid JSON and generalized the missing-detail failure.',
          }),
        )
      }

      return Promise.resolve(judgeCalls === 0 ? 'weak output' : 'better output')
    })
    const onProgress = vi.fn()

    const result = await improvePrompt(
      {
        system_prompt: 'Answer well.',
        user_prompt_template: 'Answer: {{input}}',
        test_cases: [{ input: 'What is A?', expected_output: 'A is a letter.' }],
        generator_provider: 'openai',
        generator_model: 'gpt-4o-mini',
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
        max_iterations: 3,
      },
      complete,
      onProgress,
    )

    expect(result.status).toBe('passed')
    expect(result.iterations).toHaveLength(2)
    expect(result.iterations[0]?.case_results[0]?.actual_output).toBe('weak output')
    expect(result.iterations[0]?.improvement_reasoning).toContain('Fixed the invalid JSON')
    expect(result.final_prompt).toEqual({
      system_prompt: 'Answer completely and include key details.',
      user_prompt_template: 'Answer the request clearly: {{input}}',
    })
    expect(optimizerCalls).toBe(2)
    expect(
      complete.mock.calls.some(
        ([params]) =>
          params.systemPrompt.includes('Prompt improvement strategist') &&
          params.userPrompt.includes('Previous optimizer response failed JSON validation'),
      ),
    ).toBe(true)
    expect(onProgress).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'optimizer_json_retry',
        iteration: 1,
        attempt: 1,
        parse_error: expect.stringContaining('Bad control character'),
      }),
    )
    expect(result.failure_reason).toBeNull()
  })

  test('rejects degraded candidate prompts and continues improving from the best prompt', async () => {
    const optimizerPrompts: string[] = []
    let optimizerCalls = 0
    const complete = vi.fn<PromptImproverComplete>(({ systemPrompt, userPrompt }) => {
      if (systemPrompt.includes('impartial evaluator')) {
        const passes =
          userPrompt.includes('base pass') ||
          userPrompt.includes('better pass one') ||
          userPrompt.includes('better pass two')

        return Promise.resolve(
          JSON.stringify({
            accuracy: passes ? 5 : 2,
            relevance: passes ? 5 : 3,
            instruction_following: passes ? 5 : 3,
            reasoning: passes ? 'This case passes.' : 'This case fails.',
          }),
        )
      }

      if (systemPrompt.includes('Prompt improvement strategist')) {
        optimizerCalls += 1
        optimizerPrompts.push(userPrompt)

        if (optimizerCalls === 1) {
          return Promise.resolve(
            JSON.stringify({
              system_prompt: 'Degraded system',
              user_prompt_template: 'Degraded: {{input}}',
              reasoning: 'This accidentally narrows the behavior.',
            }),
          )
        }

        return Promise.resolve(
          JSON.stringify({
            system_prompt: 'Better system',
            user_prompt_template: 'Better: {{input}}',
            reasoning: 'Preserved the passing behavior and fixed the failed case.',
          }),
        )
      }

      if (systemPrompt === 'Base system') {
        return Promise.resolve(userPrompt.includes('case one') ? 'base pass' : 'base fail')
      }

      if (systemPrompt === 'Degraded system') {
        return Promise.resolve('degraded fail')
      }

      if (systemPrompt === 'Better system') {
        return Promise.resolve(
          userPrompt.includes('case one') ? 'better pass one' : 'better pass two',
        )
      }

      return Promise.resolve('unexpected')
    })

    const result = await improvePrompt(
      {
        system_prompt: 'Base system',
        user_prompt_template: 'Base: {{input}}',
        test_cases: [
          { input: 'case one', expected_output: 'one should pass' },
          { input: 'case two', expected_output: 'two should pass' },
        ],
        generator_provider: 'openai',
        generator_model: 'gpt-4o-mini',
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
        max_iterations: 3,
      },
      complete,
    )

    expect(result.status).toBe('passed')
    expect(result.iterations).toHaveLength(3)
    expect(result.iterations[0]).toMatchObject({
      accepted: true,
      acceptance_reason: expect.stringContaining('Baseline'),
    })
    expect(result.iterations[1]).toMatchObject({
      accepted: false,
      regressed_case_numbers: [1],
    })
    expect(result.final_prompt).toEqual({
      system_prompt: 'Better system',
      user_prompt_template: 'Better: {{input}}',
    })
    expect(optimizerPrompts[1]).toContain('Current system prompt:\nBase system')
    expect(optimizerPrompts[1]).toContain('Passed evaluations to preserve')
    expect(optimizerPrompts[1]).toContain('Regressions versus best prompt')
  })
})
