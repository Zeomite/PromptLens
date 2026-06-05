import type { FastifyInstance } from 'fastify'
import { requireUser } from '../auth/request.js'
import { db } from '../db/index.js'
import {
  CaseParamsSchema,
  CreateTestCaseSchema,
  CreateTestSetSchema,
  UuidParamSchema,
  type CaseParams,
  type CreateTestCaseBody,
  type CreateTestSetBody,
  type UuidParams,
} from '../types/api.types.js'
import type { TestCaseRow, TestSetRow } from '../types/db.types.js'

export function testSetRoutes(app: FastifyInstance): void {
  app.post<{ Body: CreateTestSetBody }>('/test-sets', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return

    const body = CreateTestSetSchema.safeParse(req.body)
    if (!body.success) {
      return reply.status(400).send({ error: body.error.flatten() })
    }

    const testSet = await db.queryOne<TestSetRow>(
      'INSERT INTO test_sets (user_id, name, description) VALUES ($1, $2, $3) RETURNING *',
      [user.id, body.data.name, body.data.description ?? null],
    )

    return reply.status(201).send(testSet)
  })

  app.get('/test-sets', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return

    return db.query<TestSetRow>(
      'SELECT * FROM test_sets WHERE user_id = $1 ORDER BY created_at DESC',
      [user.id],
    )
  })

  app.post<{ Params: UuidParams; Body: CreateTestCaseBody }>(
    '/test-sets/:id/cases',
    async (req, reply) => {
      const user = await requireUser(req, reply)
      if (!user) return

      const params = UuidParamSchema.safeParse(req.params)
      const body = CreateTestCaseSchema.safeParse(req.body)

      if (!params.success) {
        return reply.status(400).send({ error: params.error.flatten() })
      }

      if (!body.success) {
        return reply.status(400).send({ error: body.error.flatten() })
      }

      const testSet = await db.queryOne<TestSetRow>(
        'SELECT * FROM test_sets WHERE id = $1 AND user_id = $2',
        [params.data.id, user.id],
      )
      if (!testSet) {
        return reply.status(404).send({ error: 'Test set not found' })
      }

      const testCase = await db.queryOne<TestCaseRow>(
        'INSERT INTO test_cases (test_set_id, input, expected_output) VALUES ($1, $2, $3) RETURNING *',
        [params.data.id, body.data.input, body.data.expected_output],
      )

      return reply.status(201).send(testCase)
    },
  )

  app.get<{ Params: UuidParams }>('/test-sets/:id/cases', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return

    const params = UuidParamSchema.safeParse(req.params)
    if (!params.success) {
      return reply.status(400).send({ error: params.error.flatten() })
    }

    const testSet = await db.queryOne<TestSetRow>(
      'SELECT * FROM test_sets WHERE id = $1 AND user_id = $2',
      [params.data.id, user.id],
    )
    if (!testSet) {
      return reply.status(404).send({ error: 'Test set not found' })
    }

    return db.query<TestCaseRow>(
      'SELECT * FROM test_cases WHERE test_set_id = $1 ORDER BY created_at ASC',
      [params.data.id],
    )
  })

  app.delete<{ Params: CaseParams }>('/test-sets/:id/cases/:caseId', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return

    const params = CaseParamsSchema.safeParse(req.params)
    if (!params.success) {
      return reply.status(400).send({ error: params.error.flatten() })
    }

    const testSet = await db.queryOne<TestSetRow>(
      'SELECT * FROM test_sets WHERE id = $1 AND user_id = $2',
      [params.data.id, user.id],
    )
    if (!testSet) {
      return reply.status(404).send({ error: 'Test set not found' })
    }

    const deleted = await db.queryOne<TestCaseRow>(
      'DELETE FROM test_cases WHERE id = $1 AND test_set_id = $2 RETURNING *',
      [params.data.caseId, params.data.id],
    )

    if (!deleted) {
      return reply.status(404).send({ error: 'Test case not found' })
    }

    return reply.status(204).send()
  })
}
