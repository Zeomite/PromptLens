import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { db } from '../../src/db/index.js'
import type { TestSetRow } from '../../src/types/db.types.js'
import { createTestUser, injectAs } from '../helpers/auth.js'

describe('improve prompt routes', () => {
  test('POST /improve-prompt requires an existing test set', async () => {
    const app = await buildApp()
    const user = await createTestUser('improve-missing@example.com')

    const response = await injectAs(app, user, {
      method: 'POST',
      url: '/improve-prompt',
      payload: {
        system_prompt: 'Answer well.',
        user_prompt_template: 'Answer: {{input}}',
        test_set_id: '00000000-0000-0000-0000-000000000000',
        generator_provider: 'openai',
        generator_model: 'gpt-4o-mini',
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
        max_iterations: 3,
      },
    })

    await app.close()

    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual({ error: 'Test set not found' })
  })

  test('POST /improve-prompt rejects empty test sets before calling LLMs', async () => {
    const user = await createTestUser('improve-empty@example.com')
    const testSet = await db.queryOne<TestSetRow>(
      'INSERT INTO test_sets (user_id, name, description) VALUES ($1, $2, $3) RETURNING *',
      [user.id, 'Empty set', null],
    )
    if (!testSet) {
      throw new Error('Failed to create test set fixture')
    }

    const app = await buildApp()

    const response = await injectAs(app, user, {
      method: 'POST',
      url: '/improve-prompt',
      payload: {
        system_prompt: 'Answer well.',
        user_prompt_template: 'Answer: {{input}}',
        test_set_id: testSet.id,
        generator_provider: 'openai',
        generator_model: 'gpt-4o-mini',
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
        max_iterations: 3,
      },
    })

    await app.close()

    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({ error: 'Test set must contain at least one test case' })
  })
})
