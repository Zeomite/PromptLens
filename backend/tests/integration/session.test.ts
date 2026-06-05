import { describe, expect, test } from 'vitest'
import { createSession, deleteSession, getSessionUser } from '../../src/auth/session.js'
import { db } from '../../src/db/index.js'
import type { UserRow } from '../../src/types/db.types.js'

async function createUser(email: string): Promise<UserRow> {
  const user = await db.queryOne<UserRow>(
    `INSERT INTO users (google_sub, email, name, avatar_url)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [`google-${email}`, email, 'Session User', null],
  )
  if (!user) throw new Error('Failed to create user')
  return user
}

describe('sessions', () => {
  test('creates, resolves, and deletes an opaque session', async () => {
    const user = await createUser('session@example.com')
    const session = await createSession(user.id)

    expect(session.token).toEqual(expect.any(String))
    expect(session.token).not.toContain(user.id)

    const resolved = await getSessionUser(session.token)
    expect(resolved?.id).toBe(user.id)

    await deleteSession(session.token)

    const deleted = await getSessionUser(session.token)
    expect(deleted).toBeNull()
  })
})
