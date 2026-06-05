import { createHash, randomBytes } from 'node:crypto'
import { env } from '../config/env.js'
import { db } from '../db/index.js'
import type { UserRow } from '../types/db.types.js'

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

export interface CreatedSession {
  token: string
  expiresAt: Date
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(`${env.SESSION_SECRET}:${token}`).digest('hex')
}

export async function createSession(userId: string): Promise<CreatedSession> {
  const token = randomBytes(32).toString('base64url')
  const tokenHash = hashSessionToken(token)
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS)

  await db.query('INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)', [
    userId,
    tokenHash,
    expiresAt,
  ])

  return { token, expiresAt }
}

export async function getSessionUser(token: string | undefined): Promise<UserRow | null> {
  if (!token) return null

  const user = await db.queryOne<UserRow>(
    `SELECT u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1
        AND s.expires_at > NOW()`,
    [hashSessionToken(token)],
  )

  return user ?? null
}

export async function deleteSession(token: string | undefined): Promise<void> {
  if (!token) return

  await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashSessionToken(token)])
}
