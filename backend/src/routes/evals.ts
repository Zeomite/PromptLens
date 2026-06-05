import type { FastifyInstance } from 'fastify'
import { requireUser } from '../auth/request.js'
import { enqueueEvalRun } from '../queues/eval.queue.js'
import { summarizeEval } from '../services/evaluator.js'
import { db } from '../db/index.js'
import {
  CreateEvalRunSchema,
  UuidParamSchema,
  type CreateEvalRunBody,
  type UuidParams,
} from '../types/api.types.js'
import type {
  EvalAggregateRow,
  EvalResultRow,
  EvalRunRow,
  PromptVersionRow,
  TestSetRow,
} from '../types/db.types.js'

export function evalRoutes(app: FastifyInstance): void {
  app.post<{ Body: CreateEvalRunBody }>('/evals', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return

    const body = CreateEvalRunSchema.safeParse(req.body)
    if (!body.success) {
      return reply.status(400).send({ error: body.error.flatten() })
    }

    const promptVersion = await db.queryOne<PromptVersionRow>(
      `SELECT pv.*
         FROM prompt_versions pv
         JOIN prompts p ON p.id = pv.prompt_id
        WHERE pv.id = $1
          AND p.user_id = $2`,
      [body.data.prompt_version_id, user.id],
    )
    if (!promptVersion) {
      return reply.status(404).send({ error: 'Prompt version not found' })
    }

    const testSet = await db.queryOne<TestSetRow>(
      'SELECT * FROM test_sets WHERE id = $1 AND user_id = $2',
      [body.data.test_set_id, user.id],
    )
    if (!testSet) {
      return reply.status(404).send({ error: 'Test set not found' })
    }

    const evalRun = await db.queryOne<EvalRunRow>(
      `INSERT INTO eval_runs (user_id, prompt_version_id, test_set_id, judge_provider, judge_model)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        user.id,
        body.data.prompt_version_id,
        body.data.test_set_id,
        body.data.judge_provider,
        body.data.judge_model,
      ],
    )

    if (!evalRun) {
      return reply.status(500).send({ error: 'Failed to create eval run' })
    }

    await enqueueEvalRun(evalRun.id)

    return reply.status(201).send(evalRun)
  })

  app.get<{ Params: UuidParams }>('/evals/:id', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return

    const params = UuidParamSchema.safeParse(req.params)
    if (!params.success) {
      return reply.status(400).send({ error: params.error.flatten() })
    }

    const evalRun = await db.queryOne<EvalAggregateRow>(
      `SELECT ev.*,
              COUNT(er.id)::int AS total_results,
              COUNT(CASE WHEN er.passed THEN 1 END)::int AS passed_results,
              AVG(er.accuracy_score) AS average_accuracy,
              AVG(er.relevance_score) AS average_relevance,
              AVG(er.instruction_following_score) AS average_instruction_following
         FROM eval_runs ev
         LEFT JOIN eval_results er ON er.eval_run_id = ev.id
        WHERE ev.id = $1
          AND ev.user_id = $2
        GROUP BY ev.id`,
      [params.data.id, user.id],
    )

    if (!evalRun) {
      return reply.status(404).send({ error: 'Eval run not found' })
    }

    return {
      ...evalRun,
      summary: summarizeEval(evalRun),
    }
  })

  app.get<{ Params: UuidParams }>('/evals/:id/results', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return

    const params = UuidParamSchema.safeParse(req.params)
    if (!params.success) {
      return reply.status(400).send({ error: params.error.flatten() })
    }

    const evalRun = await db.queryOne<EvalRunRow>(
      'SELECT * FROM eval_runs WHERE id = $1 AND user_id = $2',
      [params.data.id, user.id],
    )
    if (!evalRun) {
      return reply.status(404).send({ error: 'Eval run not found' })
    }

    return db.query<EvalResultRow>(
      'SELECT * FROM eval_results WHERE eval_run_id = $1 ORDER BY created_at ASC',
      [params.data.id],
    )
  })
}
