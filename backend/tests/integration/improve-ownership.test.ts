import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { createTestUser, injectAs } from '../helpers/auth.js'

describe('improve prompt ownership', () => {
  test('rejects another user test set', async () => {
    const app = await buildApp()
    const alice = await createTestUser('improve-alice@example.com')
    const bob = await createTestUser('improve-bob@example.com')

    const bobSet = await injectAs(app, bob, {
      method: 'POST',
      url: '/test-sets',
      payload: { name: 'Bob set' },
    })
    const bobSetBody = bobSet.json<{ id: string }>()

    const response = await injectAs(app, alice, {
      method: 'POST',
      url: '/improve-prompt',
      payload: {
        system_prompt: 'Classify.',
        user_prompt_template: 'Input: {{input}}',
        test_set_id: bobSetBody.id,
        generator_provider: 'openai',
        generator_model: 'gpt-4o-mini',
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
        max_iterations: 1,
      },
    })

    await app.close()

    expect(response.statusCode).toBe(404)
  })
})
