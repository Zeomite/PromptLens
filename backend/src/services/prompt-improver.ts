import { z } from 'zod'
import { cleanJsonLikeOutput } from '../llm/result-cleaner.js'
import { buildJudgePrompt, JUDGE_RUBRIC, parseJudgment } from './judge.js'
import type { CompleteParams, JudgmentResult } from '../types/llm.types.js'
import type { ImprovePromptBody } from '../types/api.types.js'

export type PromptImproverComplete = (params: CompleteParams) => Promise<string>

export interface ImprovedPrompt {
  system_prompt: string
  user_prompt_template: string
  reasoning: string
}

export interface PromptImproverCaseResult {
  test_case_id: string | null
  case_number: number
  input: string
  expected_output: string
  actual_output: string
  judgment: JudgmentResult
}

export interface PromptImproverTestCase {
  id?: string
  input: string
  expected_output: string
}

export interface PromptImproverInput extends Omit<ImprovePromptBody, 'test_set_id'> {
  test_cases: PromptImproverTestCase[]
}

export interface PromptImproverIteration {
  iteration: number
  prompt: {
    system_prompt: string
    user_prompt_template: string
  }
  case_results: PromptImproverCaseResult[]
  passed: boolean
  average_scores: {
    accuracy: number | null
    relevance: number | null
    instruction_following: number | null
  }
  improvement_reasoning: string | null
  accepted: boolean
  acceptance_reason: string | null
  regressed_case_numbers: number[]
}

interface IterationScore {
  passed_count: number
  average_score: number
  prompt_tokens: number
}

interface AcceptanceDecision {
  accepted: boolean
  reason: string
  regressedCaseNumbers: number[]
}

export interface PromptSizeSummary {
  system_prompt_tokens: number
  user_prompt_template_tokens: number
  total_tokens: number
  total_chars: number
}

export interface TokenOptimizationSummary {
  original: PromptSizeSummary
  passing: PromptSizeSummary | null
  compressed: PromptSizeSummary | null
  final: PromptSizeSummary
  compression_attempted: boolean
  accepted: boolean
  tokens_saved: number
  percent_saved: number
}

export interface PromptImproverResult {
  status: 'passed' | 'max_iterations' | 'failed'
  final_prompt: {
    system_prompt: string
    user_prompt_template: string
  }
  iterations: PromptImproverIteration[]
  compression_attempt: PromptImproverIteration | null
  token_optimization: TokenOptimizationSummary
  failure_reason: string | null
}

export type PromptImproverProgressEvent =
  | {
      type: 'iteration_started'
      iteration: number
      prompt: PromptImproverIteration['prompt']
    }
  | {
      type: 'iteration_completed'
      iteration: PromptImproverIteration
    }
  | {
      type: 'prompt_improved'
      iteration: number
      prompt: PromptImproverIteration['prompt']
      reasoning: string
    }
  | {
      type: 'optimizer_json_retry'
      iteration: number
      attempt: number
      max_attempts: number
      parse_error: string
      raw_response_preview: string
    }
  | {
      type: 'compression_started'
      prompt: PromptImproverIteration['prompt']
    }
  | {
      type: 'compression_completed'
      accepted: boolean
      iteration: PromptImproverIteration | null
      prompt: PromptImproverIteration['prompt']
    }

export type PromptImproverProgress = (event: PromptImproverProgressEvent) => void

const improvedPromptSchema = z.object({
  system_prompt: z.string().min(1),
  user_prompt_template: z.string().min(1).includes('{{input}}', {
    message: 'user_prompt_template must contain {{input}} placeholder',
  }),
  reasoning: z.string().min(1),
})

const MAX_OPTIMIZER_JSON_ATTEMPTS = 3

export const PROMPT_IMPROVER_RUBRIC = `
You are a Prompt improvement strategist.

Rewrite the prompt to improve general performance based on failure patterns while staying concise.

Rules:
- Do NOT copy test-case inputs, expected answers, or actual outputs into the prompt.
- Do NOT create case-specific branches or memorized examples.
- Extract generalizable instruction improvements from the failures.
- Remove redundant wording and avoid unnecessary tokens.
- Preserve the user's task intent.
- The user_prompt_template MUST contain {{input}}.
- Return ONLY valid JSON, no markdown:
{"system_prompt":"...","user_prompt_template":"...","reasoning":"one sentence explaining the general improvement"}
`.trim()

export const PROMPT_COMPRESSOR_RUBRIC = `
You are a Prompt compression strategist.

Rewrite a passing prompt to use fewer tokens while preserving the same behavior.

Rules:
- Use the original prompt only as intent context.
- Shorten the passing prompt without changing its expected outputs.
- Preserve all behavioral constraints needed for the prompt to keep passing.
- Do NOT copy test-case inputs, expected answers, or actual outputs into the prompt.
- Do NOT add examples or case-specific branches.
- The user_prompt_template MUST contain {{input}}.
- Return ONLY valid JSON, no markdown:
{"system_prompt":"...","user_prompt_template":"...","reasoning":"one sentence explaining what was shortened"}
`.trim()

function previewRawResponse(raw: string): string {
  return raw.length > 500 ? `${raw.slice(0, 500)}...` : raw
}

export function parseImprovedPrompt(raw: string): ImprovedPrompt {
  const parsed: unknown = JSON.parse(cleanJsonLikeOutput(raw))
  return improvedPromptSchema.parse(parsed)
}

function interpolate(template: string, input: string): string {
  return template.replace('{{input}}', input)
}

function estimateTokens(text: string): number {
  return text.match(/[A-Za-z0-9_]+|[^\sA-Za-z0-9_]/g)?.length ?? 0
}

function summarizePromptSize(prompt: PromptImproverIteration['prompt']): PromptSizeSummary {
  const systemPromptTokens = estimateTokens(prompt.system_prompt)
  const userPromptTemplateTokens = estimateTokens(prompt.user_prompt_template)

  return {
    system_prompt_tokens: systemPromptTokens,
    user_prompt_template_tokens: userPromptTemplateTokens,
    total_tokens: systemPromptTokens + userPromptTemplateTokens,
    total_chars: prompt.system_prompt.length + prompt.user_prompt_template.length,
  }
}

function buildTokenOptimizationSummary({
  originalPrompt,
  passingPrompt,
  compressedPrompt,
  finalPrompt,
  compressionAttempted,
  accepted,
}: {
  originalPrompt: PromptImproverIteration['prompt']
  passingPrompt: PromptImproverIteration['prompt'] | null
  compressedPrompt: PromptImproverIteration['prompt'] | null
  finalPrompt: PromptImproverIteration['prompt']
  compressionAttempted: boolean
  accepted: boolean
}): TokenOptimizationSummary {
  const original = summarizePromptSize(originalPrompt)
  const final = summarizePromptSize(finalPrompt)
  const tokensSaved = accepted ? Math.max(0, original.total_tokens - final.total_tokens) : 0

  return {
    original,
    passing: passingPrompt ? summarizePromptSize(passingPrompt) : null,
    compressed: compressedPrompt ? summarizePromptSize(compressedPrompt) : null,
    final,
    compression_attempted: compressionAttempted,
    accepted,
    tokens_saved: tokensSaved,
    percent_saved:
      accepted && original.total_tokens > 0
        ? Number(((tokensSaved / original.total_tokens) * 100).toFixed(2))
        : 0,
  }
}

function summarizeScores(caseResults: PromptImproverCaseResult[]): PromptImproverIteration['average_scores'] {
  const successful = caseResults
    .map((result) => result.judgment)
    .filter((judgment): judgment is Extract<JudgmentResult, { success: true }> => judgment.success)

  if (!successful.length) {
    return {
      accuracy: null,
      relevance: null,
      instruction_following: null,
    }
  }

  return {
    accuracy:
      successful.reduce((sum, judgment) => sum + judgment.scores.accuracy, 0) / successful.length,
    relevance:
      successful.reduce((sum, judgment) => sum + judgment.scores.relevance, 0) /
      successful.length,
    instruction_following:
      successful.reduce((sum, judgment) => sum + judgment.scores.instruction_following, 0) /
      successful.length,
  }
}

function scoreIteration(iteration: PromptImproverIteration): IterationScore {
  const totalScore = iteration.case_results.reduce((sum, result) => {
    if (!result.judgment.success) {
      return sum
    }

    return (
      sum +
      (result.judgment.scores.accuracy +
        result.judgment.scores.relevance +
        result.judgment.scores.instruction_following) /
        3
    )
  }, 0)

  return {
    passed_count: iteration.case_results.filter((result) => result.judgment.passed).length,
    average_score: iteration.case_results.length ? totalScore / iteration.case_results.length : 0,
    prompt_tokens: summarizePromptSize(iteration.prompt).total_tokens,
  }
}

function getRegressedCaseNumbers(
  candidate: PromptImproverIteration,
  best: PromptImproverIteration | null,
): number[] {
  if (!best) {
    return []
  }

  const candidateByCase = new Map(
    candidate.case_results.map((result) => [result.case_number, result] as const),
  )

  return best.case_results
    .filter((bestResult) => {
      const candidateResult = candidateByCase.get(bestResult.case_number)
      return bestResult.judgment.passed && !candidateResult?.judgment.passed
    })
    .map((result) => result.case_number)
}

function decideAcceptance(
  candidate: PromptImproverIteration,
  best: PromptImproverIteration | null,
): AcceptanceDecision {
  const regressedCaseNumbers = getRegressedCaseNumbers(candidate, best)

  if (!best) {
    return {
      accepted: true,
      reason: 'Baseline prompt accepted as the first measured prompt.',
      regressedCaseNumbers,
    }
  }

  const candidateScore = scoreIteration(candidate)
  const bestScore = scoreIteration(best)
  const scoreDelta = candidateScore.average_score - bestScore.average_score

  if (candidateScore.passed_count > bestScore.passed_count) {
    return {
      accepted: true,
      reason: `Accepted: pass count improved from ${bestScore.passed_count} to ${candidateScore.passed_count}.`,
      regressedCaseNumbers,
    }
  }

  if (candidateScore.passed_count < bestScore.passed_count) {
    return {
      accepted: false,
      reason: `Rejected: pass count dropped from ${bestScore.passed_count} to ${candidateScore.passed_count}.`,
      regressedCaseNumbers,
    }
  }

  if (scoreDelta > 0.01) {
    return {
      accepted: true,
      reason: `Accepted: average judge score improved by ${scoreDelta.toFixed(2)} with the same pass count.`,
      regressedCaseNumbers,
    }
  }

  if (scoreDelta < -0.01) {
    return {
      accepted: false,
      reason: `Rejected: average judge score dropped by ${Math.abs(scoreDelta).toFixed(2)} with the same pass count.`,
      regressedCaseNumbers,
    }
  }

  if (candidateScore.prompt_tokens < bestScore.prompt_tokens) {
    return {
      accepted: true,
      reason: `Accepted: same score with fewer estimated prompt tokens (${bestScore.prompt_tokens} -> ${candidateScore.prompt_tokens}).`,
      regressedCaseNumbers,
    }
  }

  return {
    accepted: false,
    reason: 'Rejected: no quality or token improvement over the best prompt.',
    regressedCaseNumbers,
  }
}

function applyAcceptanceDecision(
  iteration: PromptImproverIteration,
  decision: AcceptanceDecision,
): void {
  iteration.accepted = decision.accepted
  iteration.acceptance_reason = decision.reason
  iteration.regressed_case_numbers = decision.regressedCaseNumbers
}

function formatCaseResult(result: PromptImproverCaseResult, label: string): string {
  const reasoning = result.judgment.success
    ? result.judgment.scores.reasoning
    : result.judgment.parseError

  return [
    `${label}:`,
    `Case number: ${result.case_number}`,
    `Input: ${result.input}`,
    `Expected output: ${result.expected_output}`,
    `Actual output: ${result.actual_output}`,
    `Judge reasoning: ${reasoning}`,
  ].join('\n')
}

function buildImprovementPrompt(
  iteration: PromptImproverIteration,
  promptToImprove: PromptImproverIteration['prompt'] = iteration.prompt,
  bestIteration: PromptImproverIteration | null = null,
): string {
  const failures = iteration.case_results
    .filter((result) => !result.judgment.passed)
    .map((result, index) => formatCaseResult(result, `Failure ${index + 1}`))
    .join('\n\n')
  const passingCases = (bestIteration ?? iteration).case_results
    .filter((result) => result.judgment.passed)
    .map((result, index) => formatCaseResult(result, `Passing case ${index + 1}`))
    .join('\n\n')
  const regressions = iteration.regressed_case_numbers.length
    ? iteration.regressed_case_numbers
        .map((caseNumber) => `Case ${caseNumber} passed on the best prompt but failed here.`)
        .join('\n')
    : 'None detected.'

  return [
    'Current system prompt:',
    promptToImprove.system_prompt,
    '',
    'Current user prompt template:',
    promptToImprove.user_prompt_template,
    '',
    'Failed evaluations to generalize from:',
    failures || 'None.',
    '',
    'Passed evaluations to preserve:',
    passingCases || 'None yet.',
    '',
    'Regressions versus best prompt:',
    regressions,
    '',
    'Improve the current prompt by addressing failures while preserving the passing behavior.',
    'Do not accept changes that trade one passing case for another failing case.',
  ].join('\n')
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function buildImprovementRepairPrompt({
  originalRequest,
  parseError,
  rawResponse,
}: {
  originalRequest: string
  parseError: string
  rawResponse: string
}): string {
  return [
    originalRequest,
    '',
    'Previous optimizer response failed JSON validation.',
    `Parse error: ${parseError}`,
    '',
    'Invalid optimizer response:',
    rawResponse,
    '',
    'Return a corrected improved prompt as ONLY valid JSON matching this exact shape:',
    '{"system_prompt":"...","user_prompt_template":"...{{input}}...","reasoning":"one sentence"}',
    '',
    'Do not add markdown, comments, control characters, or unescaped newlines inside JSON strings.',
  ].join('\n')
}

async function requestImprovedPrompt(
  body: PromptImproverInput,
  complete: PromptImproverComplete,
  iteration: PromptImproverIteration,
  promptToImprove: PromptImproverIteration['prompt'],
  bestIteration: PromptImproverIteration | null,
  onProgress?: PromptImproverProgress,
): Promise<ImprovedPrompt> {
  const originalRequest = buildImprovementPrompt(iteration, promptToImprove, bestIteration)
  let userPrompt = originalRequest
  let lastError = 'Unknown parse error'

  for (let attempt = 1; attempt <= MAX_OPTIMIZER_JSON_ATTEMPTS; attempt += 1) {
    const rawResponse = await complete({
      provider: body.generator_provider,
      model: body.generator_model,
      systemPrompt: PROMPT_IMPROVER_RUBRIC,
      userPrompt,
    })

    try {
      return parseImprovedPrompt(rawResponse)
    } catch (error) {
      lastError = describeError(error)
      onProgress?.({
        type: 'optimizer_json_retry',
        iteration: iteration.iteration,
        attempt,
        max_attempts: MAX_OPTIMIZER_JSON_ATTEMPTS,
        parse_error: lastError,
        raw_response_preview: previewRawResponse(rawResponse),
      })

      if (attempt === MAX_OPTIMIZER_JSON_ATTEMPTS) {
        break
      }

      userPrompt = buildImprovementRepairPrompt({
        originalRequest,
        parseError: lastError,
        rawResponse,
      })
    }
  }

  throw new Error(
    `Could not parse improved prompt JSON after ${MAX_OPTIMIZER_JSON_ATTEMPTS} attempts: ${lastError}`,
  )
}

function buildCompressionPrompt(
  originalPrompt: PromptImproverIteration['prompt'],
  passingPrompt: PromptImproverIteration['prompt'],
): string {
  return [
    'Original prompt for intent context:',
    'System prompt:',
    originalPrompt.system_prompt,
    '',
    'User prompt template:',
    originalPrompt.user_prompt_template,
    '',
    'Passing prompt to compress:',
    'System prompt:',
    passingPrompt.system_prompt,
    '',
    'User prompt template:',
    passingPrompt.user_prompt_template,
    '',
    'Shorten the passing prompt while preserving the original task intent and passing behavior.',
  ].join('\n')
}

async function runIteration(
  body: PromptImproverInput,
  complete: PromptImproverComplete,
  iteration: number,
  prompt: PromptImproverIteration['prompt'],
): Promise<PromptImproverIteration> {
  const caseResults = await Promise.all(
    body.test_cases.map(async (testCase, index) => {
      const actualOutput = await complete({
        provider: body.generator_provider,
        model: body.generator_model,
        systemPrompt: prompt.system_prompt,
        userPrompt: interpolate(prompt.user_prompt_template, testCase.input),
      })

      const rawJudgment = await complete({
        provider: body.judge_provider,
        model: body.judge_model,
        systemPrompt: JUDGE_RUBRIC,
        userPrompt: buildJudgePrompt(testCase.input, testCase.expected_output, actualOutput),
      })

      return {
        test_case_id: testCase.id ?? null,
        case_number: index + 1,
        input: testCase.input,
        expected_output: testCase.expected_output,
        actual_output: actualOutput,
        judgment: parseJudgment(rawJudgment),
      }
    }),
  )

  return {
    iteration,
    prompt,
    case_results: caseResults,
    passed: caseResults.every((result) => result.judgment.passed),
    average_scores: summarizeScores(caseResults),
    improvement_reasoning: null,
    accepted: false,
    acceptance_reason: null,
    regressed_case_numbers: [],
  }
}

export async function improvePrompt(
  body: PromptImproverInput,
  complete: PromptImproverComplete,
  onProgress?: PromptImproverProgress,
): Promise<PromptImproverResult> {
  const iterations: PromptImproverIteration[] = []
  const originalPrompt = {
    system_prompt: body.system_prompt,
    user_prompt_template: body.user_prompt_template,
  }
  let currentPrompt = originalPrompt
  let bestPrompt = originalPrompt
  let bestIteration: PromptImproverIteration | null = null

  for (let iterationNumber = 1; iterationNumber <= body.max_iterations; iterationNumber += 1) {
    onProgress?.({ type: 'iteration_started', iteration: iterationNumber, prompt: currentPrompt })
    const iteration = await runIteration(body, complete, iterationNumber, currentPrompt)
    const acceptance = decideAcceptance(iteration, bestIteration)
    applyAcceptanceDecision(iteration, acceptance)
    if (acceptance.accepted) {
      bestPrompt = currentPrompt
      bestIteration = iteration
    }
    iterations.push(iteration)
    onProgress?.({ type: 'iteration_completed', iteration })

    if (iteration.passed && iteration.accepted) {
      let compressed: ImprovedPrompt
      try {
        onProgress?.({ type: 'compression_started', prompt: bestPrompt })
        compressed = parseImprovedPrompt(
          await complete({
            provider: body.generator_provider,
            model: body.generator_model,
            systemPrompt: PROMPT_COMPRESSOR_RUBRIC,
            userPrompt: buildCompressionPrompt(originalPrompt, bestPrompt),
          }),
        )
      } catch {
        return {
          status: 'passed',
          final_prompt: bestPrompt,
          iterations,
          compression_attempt: null,
          token_optimization: buildTokenOptimizationSummary({
            originalPrompt,
            passingPrompt: bestPrompt,
            compressedPrompt: null,
            finalPrompt: bestPrompt,
            compressionAttempted: true,
            accepted: false,
          }),
          failure_reason: null,
        }
      }

      const compressedPrompt = {
        system_prompt: compressed.system_prompt,
        user_prompt_template: compressed.user_prompt_template,
      }

      const passingSize = summarizePromptSize(bestPrompt)
      const compressedSize = summarizePromptSize(compressedPrompt)

      if (compressedSize.total_tokens >= passingSize.total_tokens) {
        return {
          status: 'passed',
          final_prompt: bestPrompt,
          iterations,
          compression_attempt: null,
          token_optimization: buildTokenOptimizationSummary({
            originalPrompt,
            passingPrompt: bestPrompt,
            compressedPrompt,
            finalPrompt: bestPrompt,
            compressionAttempted: true,
            accepted: false,
          }),
          failure_reason: null,
        }
      }

      const compressionAttempt = await runIteration(
        body,
        complete,
        iterationNumber + 1,
        compressedPrompt,
      )
      const compressionDecision: AcceptanceDecision = {
        accepted: compressionAttempt.passed,
        reason: compressionAttempt.passed
          ? 'Accepted: compressed prompt preserved passing behavior.'
          : 'Rejected: compressed prompt failed validation.',
        regressedCaseNumbers: getRegressedCaseNumbers(compressionAttempt, bestIteration),
      }
      applyAcceptanceDecision(compressionAttempt, compressionDecision)
      const finalPrompt = compressionAttempt.passed ? compressedPrompt : bestPrompt
      onProgress?.({
        type: 'compression_completed',
        accepted: compressionAttempt.passed,
        iteration: compressionAttempt,
        prompt: finalPrompt,
      })

      return {
        status: 'passed',
        final_prompt: finalPrompt,
        iterations,
        compression_attempt: compressionAttempt,
        token_optimization: buildTokenOptimizationSummary({
          originalPrompt,
          passingPrompt: bestPrompt,
          compressedPrompt,
          finalPrompt,
          compressionAttempted: true,
          accepted: compressionAttempt.passed,
        }),
        failure_reason: null,
      }
    }

    if (iterationNumber === body.max_iterations) {
      break
    }

    let improved: ImprovedPrompt
    try {
      improved = await requestImprovedPrompt(
        body,
        complete,
        iteration,
        bestPrompt,
        bestIteration,
        onProgress,
      )
    } catch (error) {
      const failureReason =
        error instanceof Error && error.message.startsWith('Could not parse improved prompt JSON')
          ? error.message
          : `Could not parse improved prompt JSON: ${describeError(error)}`

      return {
        status: 'failed',
        final_prompt: bestPrompt,
        iterations,
        compression_attempt: null,
        token_optimization: buildTokenOptimizationSummary({
          originalPrompt,
          passingPrompt: null,
          compressedPrompt: null,
          finalPrompt: bestPrompt,
          compressionAttempted: false,
          accepted: false,
        }),
        failure_reason: failureReason,
      }
    }

    iteration.improvement_reasoning = improved.reasoning
    currentPrompt = {
      system_prompt: improved.system_prompt,
      user_prompt_template: improved.user_prompt_template,
    }
    onProgress?.({
      type: 'prompt_improved',
      iteration: iterationNumber,
      prompt: currentPrompt,
      reasoning: improved.reasoning,
    })
  }

  return {
    status: 'max_iterations',
    final_prompt: bestPrompt,
    iterations,
    compression_attempt: null,
    token_optimization: buildTokenOptimizationSummary({
      originalPrompt,
      passingPrompt: null,
      compressedPrompt: null,
      finalPrompt: bestPrompt,
      compressionAttempted: false,
      accepted: false,
    }),
    failure_reason: null,
  }
}
