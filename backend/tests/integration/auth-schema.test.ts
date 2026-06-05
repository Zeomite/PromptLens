import { describe, expect, test } from 'vitest'
import { db } from '../../src/db/index.js'

describe('auth schema', () => {
  test('creates users, sessions, and owner columns', async () => {
    const user = await db.queryOne<{ id: string }>(
      `INSERT INTO users (google_sub, email, name, avatar_url)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      ['google-user-1', 'user@example.com', 'User One', null],
    )

    expect(user?.id).toEqual(expect.any(String))

    const prompt = await db.queryOne<{ user_id: string }>(
      'INSERT INTO prompts (user_id, name, description) VALUES ($1, $2, $3) RETURNING user_id',
      [user!.id, 'Owned prompt', null],
    )

    const testSet = await db.queryOne<{ user_id: string }>(
      'INSERT INTO test_sets (user_id, name, description) VALUES ($1, $2, $3) RETURNING user_id',
      [user!.id, 'Owned set', null],
    )

    expect(prompt?.user_id).toBe(user!.id)
    expect(testSet?.user_id).toBe(user!.id)
  })
})
