import type { FastifyInstance, LightMyRequestResponse } from 'fastify'
import { createSession } from '../../src/auth/session.js'
import { env } from '../../src/config/env.js'
import { db } from '../../src/db/index.js'
import type { UserRow } from '../../src/types/db.types.js'

type InjectMethod = 'DELETE' | 'GET' | 'HEAD' | 'PATCH' | 'POST' | 'PUT' | 'OPTIONS'

interface InjectAsOptions {
  method: InjectMethod
  url: string
  payload?: unknown
  headers?: Record<string, string>
}

export async function createTestUser(email = 'user@example.com'): Promise<UserRow> {
  const user = await db.queryOne<UserRow>(
    `INSERT INTO users (google_sub, email, name, avatar_url)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [`google-${email}`, email, email.split('@')[0], null],
  )
  if (!user) throw new Error('Failed to create test user')
  return user
}

export async function authCookieFor(userId: string): Promise<string> {
  const session = await createSession(userId)
  return `${env.SESSION_COOKIE_NAME}=${encodeURIComponent(session.token)}`
}

export async function injectAs(
  app: FastifyInstance,
  user: UserRow,
  options: InjectAsOptions,
): Promise<LightMyRequestResponse> {
  const cookie = await authCookieFor(user.id)
  const injectRequest = app.inject.bind(app) as unknown as (
    options: InjectAsOptions,
  ) => Promise<LightMyRequestResponse>

  return injectRequest({
    ...options,
    headers: {
      ...(options.headers ?? {}),
      cookie,
    },
  })
}
