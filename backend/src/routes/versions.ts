import { createTwoFilesPatch } from 'diff'
import type { FastifyInstance } from 'fastify'
import { requireUser } from '../auth/request.js'
import { db } from '../db/index.js'
import { llmRegistry } from '../llm/registry.js'
import {
  CompareVersionsSchema,
  CreateVersionSchema,
  UuidParamSchema,
  type CompareVersionsQuery,
  type CreateVersionBody,
  type UuidParams,
} from '../types/api.types.js'
import type { PromptRow, PromptVersionRow, VersionScoreRow } from '../types/db.types.js'

function combinedPrompt(
  version: Pick<PromptVersionRow, 'system_prompt' | 'user_prompt_template'>,
): string {
  return `SYSTEM:\n${version.system_prompt}\n\nUSER:\n${version.user_prompt_template}`
}

function isSupportedProviderModel(provider: string, model: string): boolean {
  return llmRegistry.list().some((item) => item.name === provider && item.models.includes(model))
}

export function versionRoutes(app: FastifyInstance): void {
  app.post<{ Params: UuidParams; Body: CreateVersionBody }>(
    '/prompts/:id/versions',
    async (req, reply) => {
      const user = await requireUser(req, reply)
      if (!user) return

      const params = UuidParamSchema.safeParse(req.params)
      const body = CreateVersionSchema.safeParse(req.body)

      if (!params.success) {
        return reply.status(400).send({ error: params.error.flatten() })
      }

      if (!body.success) {
        return reply.status(400).send({ error: body.error.flatten() })
      }

      if (!isSupportedProviderModel(body.data.provider, body.data.model)) {
        return reply.status(400).send({ error: 'Unsupported provider/model combination' })
      }

      const prompt = await db.queryOne<PromptRow>(
        'SELECT * FROM prompts WHERE id = $1 AND user_id = $2',
        [params.data.id, user.id],
      )
      if (!prompt) {
        return reply.status(404).send({ error: 'Prompt not found' })
      }

      const previous = await db.queryOne<PromptVersionRow>(
        'SELECT * FROM prompt_versions WHERE prompt_id = $1 ORDER BY version_number DESC LIMIT 1',
        [params.data.id],
      )
      const nextVersionNumber = previous ? previous.version_number + 1 : 1
      const nextCombined = `SYSTEM:\n${body.data.system_prompt}\n\nUSER:\n${body.data.user_prompt_template}`
      const diffFromPrevious = previous
        ? createTwoFilesPatch(
            `v${previous.version_number}`,
            `v${nextVersionNumber}`,
            combinedPrompt(previous),
            nextCombined,
          )
        : (body.data.diff_note ?? null)

      const version = await db.queryOne<PromptVersionRow>(
        `INSERT INTO prompt_versions
          (prompt_id, version_number, system_prompt, user_prompt_template, provider, model, diff_from_previous)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING *`,
        [
          params.data.id,
          nextVersionNumber,
          body.data.system_prompt,
          body.data.user_prompt_template,
          body.data.provider,
          body.data.model,
          diffFromPrevious,
        ],
      )

      return reply.status(201).send(version)
    },
  )

  app.get<{ Params: UuidParams }>('/prompts/:id/versions', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return

    const params = UuidParamSchema.safeParse(req.params)
    if (!params.success) {
      return reply.status(400).send({ error: params.error.flatten() })
    }

    const prompt = await db.queryOne<PromptRow>(
      'SELECT * FROM prompts WHERE id = $1 AND user_id = $2',
      [params.data.id, user.id],
    )
    if (!prompt) {
      return reply.status(404).send({ error: 'Prompt not found' })
    }

    const rows = await db.query<VersionScoreRow>(
      `SELECT pv.*,
              AVG(er.accuracy_score) AS average_accuracy,
              AVG(er.relevance_score) AS average_relevance,
              AVG(er.instruction_following_score) AS average_instruction_following,
              AVG(CASE WHEN er.passed THEN 1.0 ELSE 0.0 END) AS pass_rate
         FROM prompt_versions pv
         LEFT JOIN eval_runs ev ON ev.prompt_version_id = pv.id
         LEFT JOIN eval_results er ON er.eval_run_id = ev.id
        WHERE pv.prompt_id = $1
        GROUP BY pv.id
        ORDER BY pv.version_number DESC`,
      [params.data.id],
    )

    return rows
  })

  app.get<{ Params: UuidParams; Querystring: CompareVersionsQuery }>(
    '/prompts/:id/versions/compare',
    async (req, reply) => {
      const user = await requireUser(req, reply)
      if (!user) return

      const params = UuidParamSchema.safeParse(req.params)
      const query = CompareVersionsSchema.safeParse(req.query)

      if (!params.success) {
        return reply.status(400).send({ error: params.error.flatten() })
      }

      if (!query.success) {
        return reply.status(400).send({ error: query.error.flatten() })
      }

      const prompt = await db.queryOne<PromptRow>(
        'SELECT * FROM prompts WHERE id = $1 AND user_id = $2',
        [params.data.id, user.id],
      )
      if (!prompt) {
        return reply.status(404).send({ error: 'Prompt not found' })
      }

      const versions = await db.query<PromptVersionRow>(
        `SELECT * FROM prompt_versions
          WHERE prompt_id = $1 AND version_number IN ($2, $3)
          ORDER BY version_number ASC`,
        [params.data.id, query.data.v1, query.data.v2],
      )

      if (versions.length !== 2) {
        return reply.status(404).send({ error: 'One or both versions not found' })
      }

      const first = versions.find((version) => version.version_number === query.data.v1)
      const second = versions.find((version) => version.version_number === query.data.v2)

      if (!first || !second) {
        return reply.status(404).send({ error: 'One or both versions not found' })
      }

      return {
        v1: first,
        v2: second,
        diff: createTwoFilesPatch(
          `v${first.version_number}`,
          `v${second.version_number}`,
          combinedPrompt(first),
          combinedPrompt(second),
        ),
      }
    },
  )
}
