import { randomBytes } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import {
  clearCookie,
  getSessionCookie,
  OAUTH_STATE_COOKIE,
  parseCookieHeader,
  serializeCookie,
} from '../auth/cookies.js'
import { buildGoogleAuthUrl, exchangeGoogleCode } from '../auth/google.js'
import { getCurrentUser } from '../auth/request.js'
import { createSession, deleteSession } from '../auth/session.js'
import { env } from '../config/env.js'
import { db } from '../db/index.js'
import type { AuthUserResponse } from '../types/api.types.js'
import type { UserRow } from '../types/db.types.js'

function toAuthUser(user: UserRow): AuthUserResponse {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatar_url: user.avatar_url,
  }
}

export function authRoutes(app: FastifyInstance): void {
  app.get('/auth/google/start', async (_req, reply) => {
    try {
      const state = randomBytes(24).toString('base64url')
      const url = buildGoogleAuthUrl(state)
      return reply
        .header('Set-Cookie', serializeCookie(OAUTH_STATE_COOKIE, state, { maxAge: 300 }))
        .redirect(url)
    } catch (error) {
      return reply
        .status(500)
        .send({ error: error instanceof Error ? error.message : String(error) })
    }
  })

  app.get<{ Querystring: { code?: string; state?: string } }>(
    '/auth/google/callback',
    async (req, reply) => {
      const cookies = parseCookieHeader(req.headers.cookie)
      if (!req.query.code || !req.query.state || cookies[OAUTH_STATE_COOKIE] !== req.query.state) {
        return reply.status(400).send({ error: 'Invalid OAuth callback' })
      }

      const identity = await exchangeGoogleCode(req.query.code)
      const user = await db.queryOne<UserRow>(
        `INSERT INTO users (google_sub, email, name, avatar_url)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (google_sub)
         DO UPDATE SET email = EXCLUDED.email,
                       name = EXCLUDED.name,
                       avatar_url = EXCLUDED.avatar_url,
                       updated_at = NOW()
         RETURNING *`,
        [identity.sub, identity.email, identity.name, identity.picture],
      )
      if (!user) return reply.status(500).send({ error: 'Failed to create user' })

      const session = await createSession(user.id)
      return reply
        .headers({
          'Set-Cookie': [
            serializeCookie(env.SESSION_COOKIE_NAME, session.token, { expires: session.expiresAt }),
            clearCookie(OAUTH_STATE_COOKIE),
          ],
        })
        .redirect(env.FRONTEND_URL)
    },
  )

  app.get('/auth/me', async (req, reply) => {
    const user = await getCurrentUser(req)
    if (!user) return reply.status(401).send({ error: 'Authentication required' })
    return toAuthUser(user)
  })

  app.post('/auth/logout', async (req, reply) => {
    await deleteSession(getSessionCookie(req.headers.cookie))
    return reply.header('Set-Cookie', clearCookie(env.SESSION_COOKIE_NAME)).status(204).send()
  })
}
