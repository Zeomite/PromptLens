import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { db } from '../../src/db/index.js'
import type { TestSetRow } from '../../src/types/db.types.js'

describe('improve prompt routes', () => {
  test('POST /improve-prompt requires an existing test set', async () => {
    const app = await buildApp()

    const response = await app.inject({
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
    const testSet = await db.queryOne<TestSetRow>(
      'INSERT INTO test_sets (name, description) VALUES ($1, $2) RETURNING *',
      ['Empty set', null],
    )
    if (!testSet) {
      throw new Error('Failed to create test set fixture')
    }

    const app = await buildApp()

    const response = await app.inject({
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
