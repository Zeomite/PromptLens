import type { FastifyInstance } from 'fastify'
import { requireUser } from '../auth/request.js'
import { db } from '../db/index.js'
import {
  CreatePromptSchema,
  UpdatePromptSchema,
  UuidParamSchema,
  type CreatePromptBody,
  type UpdatePromptBody,
  type UuidParams,
} from '../types/api.types.js'
import type { PromptListRow, PromptRow, PromptVersionRow } from '../types/db.types.js'

export function promptRoutes(app: FastifyInstance): void {
  app.post<{ Body: CreatePromptBody }>('/prompts', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return

    const body = CreatePromptSchema.safeParse(req.body)
    if (!body.success) {
      return reply.status(400).send({ error: body.error.flatten() })
    }

    const prompt = await db.queryOne<PromptRow>(
      'INSERT INTO prompts (user_id, name, description) VALUES ($1, $2, $3) RETURNING *',
      [user.id, body.data.name, body.data.description ?? null],
    )

    return reply.status(201).send(prompt)
  })

  app.get('/prompts', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return

    return db.query<PromptListRow>(
      `SELECT p.*,
              latest.version_number AS latest_version_number,
              latest.provider AS latest_provider,
              latest.model AS latest_model
         FROM prompts p
         LEFT JOIN LATERAL (
           SELECT version_number, provider, model
             FROM prompt_versions pv
            WHERE pv.prompt_id = p.id
            ORDER BY pv.version_number DESC
            LIMIT 1
         ) latest ON TRUE
        WHERE p.user_id = $1
        ORDER BY p.created_at DESC`,
      [user.id],
    )
  })

  app.get<{ Params: UuidParams }>('/prompts/:id', async (req, reply) => {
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

    const versions = await db.query<PromptVersionRow>(
      'SELECT * FROM prompt_versions WHERE prompt_id = $1 ORDER BY version_number DESC',
      [params.data.id],
    )

    return { ...prompt, versions }
  })

  app.patch<{ Params: UuidParams; Body: UpdatePromptBody }>('/prompts/:id', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return

    const params = UuidParamSchema.safeParse(req.params)
    const body = UpdatePromptSchema.safeParse(req.body)

    if (!params.success) {
      return reply.status(400).send({ error: params.error.flatten() })
    }

    if (!body.success) {
      return reply.status(400).send({ error: body.error.flatten() })
    }

    const existing = await db.queryOne<PromptRow>(
      'SELECT * FROM prompts WHERE id = $1 AND user_id = $2',
      [params.data.id, user.id],
    )
    if (!existing) {
      return reply.status(404).send({ error: 'Prompt not found' })
    }

    const prompt = await db.queryOne<PromptRow>(
      `UPDATE prompts
          SET name = $2,
              description = $3
        WHERE id = $1 AND user_id = $4
        RETURNING *`,
      [
        params.data.id,
        body.data.name ?? existing.name,
        body.data.description === undefined ? existing.description : body.data.description,
        user.id,
      ],
    )

    return prompt
  })
}
