import type { FastifyInstance } from 'fastify'
import { requireUser } from '../auth/request.js'
import { db } from '../db/index.js'
import { llmRegistry } from '../llm/registry.js'
import {
  improvePrompt,
  type PromptImproverInput,
  type PromptImproverProgressEvent,
  type PromptImproverResult,
} from '../services/prompt-improver.js'
import { ImprovePromptSchema, type ImprovePromptBody } from '../types/api.types.js'
import type { TestCaseRow, TestSetRow } from '../types/db.types.js'

async function buildImproverInput(
  body: ImprovePromptBody,
  userId: string,
): Promise<PromptImproverInput> {
  const testSet = await db.queryOne<TestSetRow>(
    'SELECT * FROM test_sets WHERE id = $1 AND user_id = $2',
    [body.test_set_id, userId],
  )
  if (!testSet) {
    throw new Error('TEST_SET_NOT_FOUND')
  }

  const testCases = await db.query<TestCaseRow>(
    'SELECT * FROM test_cases WHERE test_set_id = $1 ORDER BY created_at ASC',
    [body.test_set_id],
  )
  if (!testCases.length) {
    throw new Error('EMPTY_TEST_SET')
  }

  return {
    ...body,
    test_cases: testCases.map((testCase) => ({
      id: testCase.id,
      input: testCase.input,
      expected_output: testCase.expected_output,
    })),
  }
}

export function improvePromptRoutes(app: FastifyInstance): void {
  app.post<{ Body: ImprovePromptBody }>('/improve-prompt', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return

    const body = ImprovePromptSchema.safeParse(req.body)
    if (!body.success) {
      return reply.status(400).send({ error: body.error.flatten() })
    }

    try {
      const improverInput = await buildImproverInput(body.data, user.id)
      return await improvePrompt(improverInput, (params) => llmRegistry.complete(params))
    } catch (error) {
      if (error instanceof Error && error.message === 'TEST_SET_NOT_FOUND') {
        return reply.status(404).send({ error: 'Test set not found' })
      }

      if (error instanceof Error && error.message === 'EMPTY_TEST_SET') {
        return reply.status(400).send({ error: 'Test set must contain at least one test case' })
      }

      return reply.status(500).send({
        error: error instanceof Error ? error.message : String(error),
      })
    }
  })

  app.options('/improve-prompt/stream', async (_req, reply) => {
    return reply
      .header('Access-Control-Allow-Origin', '*')
      .header('Access-Control-Allow-Methods', 'POST, OPTIONS')
      .header('Access-Control-Allow-Headers', 'Content-Type, Accept')
      .status(204)
      .send()
  })

  app.post<{ Body: ImprovePromptBody }>('/improve-prompt/stream', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return

    const body = ImprovePromptSchema.safeParse(req.body)
    if (!body.success) {
      return reply.status(400).send({ error: body.error.flatten() })
    }

    reply.hijack()
    reply.raw.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept',
    })

    const writeEvent = (
      event:
        | { type: 'progress'; event: PromptImproverProgressEvent }
        | { type: 'done'; result: PromptImproverResult }
        | { type: 'error'; error: string },
    ): void => {
      reply.raw.write(`${JSON.stringify(event)}\n`)
    }

    try {
      const improverInput = await buildImproverInput(body.data, user.id)
      const result = await improvePrompt(
        improverInput,
        (params) => llmRegistry.complete(params),
        (event) => writeEvent({ type: 'progress', event }),
      )
      writeEvent({ type: 'done', result })
    } catch (error) {
      const message =
        error instanceof Error && error.message === 'TEST_SET_NOT_FOUND'
          ? 'Test set not found'
          : error instanceof Error && error.message === 'EMPTY_TEST_SET'
            ? 'Test set must contain at least one test case'
            : error instanceof Error
              ? error.message
              : String(error)
      writeEvent({ type: 'error', error: message })
    } finally {
      reply.raw.end()
    }
  })
}
