import { Worker, type Job } from 'bullmq'
import { env } from '../config/env.js'
import { db } from '../db/index.js'
import { llmRegistry } from '../llm/registry.js'
import { JUDGE_RUBRIC, buildJudgePrompt, parseJudgment } from '../services/judge.js'
import type { EvalRunRow, PromptVersionRow, TestCaseRow } from '../types/db.types.js'
import type { EvalJobData } from '../queues/eval.queue.js'

async function markFailed(evalRunId: string): Promise<void> {
  await db.query("UPDATE eval_runs SET status = 'failed', completed_at = NOW() WHERE id = $1", [
    evalRunId,
  ])
}

async function processEvalJob(job: Job<EvalJobData>): Promise<void> {
  const { evalRunId } = job.data

  try {
    const evalRun = await db.queryOne<EvalRunRow>('SELECT * FROM eval_runs WHERE id = $1', [
      evalRunId,
    ])
    if (!evalRun) {
      throw new Error(`EvalRun ${evalRunId} not found`)
    }

    const version = await db.queryOne<PromptVersionRow>(
      'SELECT * FROM prompt_versions WHERE id = $1',
      [evalRun.prompt_version_id],
    )
    if (!version) {
      throw new Error(`PromptVersion ${evalRun.prompt_version_id} not found`)
    }

    const testCases = await db.query<TestCaseRow>(
      'SELECT * FROM test_cases WHERE test_set_id = $1 ORDER BY created_at ASC',
      [evalRun.test_set_id],
    )

    await db.query("UPDATE eval_runs SET status = 'running' WHERE id = $1", [evalRunId])

    const chunks: TestCaseRow[][] = []
    for (let index = 0; index < testCases.length; index += 3) {
      chunks.push(testCases.slice(index, index + 3))
    }

    for (const chunk of chunks) {
      await Promise.all(
        chunk.map(async (testCase) => {
          const interpolated = version.user_prompt_template.replace('{{input}}', testCase.input)

          const actualOutput = await llmRegistry.complete({
            provider: version.provider,
            model: version.model,
            systemPrompt: version.system_prompt,
            userPrompt: interpolated,
          })

          const rawJudgment = await llmRegistry.complete({
            provider: evalRun.judge_provider,
            model: evalRun.judge_model,
            systemPrompt: JUDGE_RUBRIC,
            userPrompt: buildJudgePrompt(testCase.input, testCase.expected_output, actualOutput),
          })

          const judgment = parseJudgment(rawJudgment)

          await db.query(
            `INSERT INTO eval_results
              (eval_run_id, test_case_id, actual_output, accuracy_score, relevance_score,
               instruction_following_score, judge_reasoning, passed)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [
              evalRunId,
              testCase.id,
              actualOutput,
              judgment.success ? judgment.scores.accuracy : null,
              judgment.success ? judgment.scores.relevance : null,
              judgment.success ? judgment.scores.instruction_following : null,
              judgment.success ? judgment.scores.reasoning : judgment.parseError,
              judgment.passed,
            ],
          )
        }),
      )
    }

    await db.query(
      "UPDATE eval_runs SET status = 'completed', completed_at = NOW() WHERE id = $1",
      [evalRunId],
    )
  } catch (error) {
    await markFailed(evalRunId)
    throw error
  }
}

export function startEvalWorker(): Worker<EvalJobData> {
  return new Worker<EvalJobData>('eval-queue', processEvalJob, {
    connection: { url: env.REDIS_URL },
    concurrency: 1,
  })
}

if (import.meta.url === `file://${process.argv[1] ?? ''}`) {
  startEvalWorker()
}
