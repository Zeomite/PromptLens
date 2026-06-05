import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { createTestUser, injectAs } from '../helpers/auth.js'

describe('eval ownership', () => {
  test('rejects eval creation when prompt version and test set belong to different users', async () => {
    const app = await buildApp()
    const alice = await createTestUser('eval-alice@example.com')
    const bob = await createTestUser('eval-bob@example.com')

    const alicePrompt = await injectAs(app, alice, {
      method: 'POST',
      url: '/prompts',
      payload: { name: 'Alice prompt' },
    })
    const alicePromptBody = alicePrompt.json<{ id: string }>()
    const aliceVersion = await injectAs(app, alice, {
      method: 'POST',
      url: `/prompts/${alicePromptBody.id}/versions`,
      payload: {
        system_prompt: 'Classify.',
        user_prompt_template: 'Input: {{input}}',
        provider: 'openai',
        model: 'gpt-4o-mini',
      },
    })
    const bobSet = await injectAs(app, bob, {
      method: 'POST',
      url: '/test-sets',
      payload: { name: 'Bob set' },
    })
    const aliceVersionBody = aliceVersion.json<{ id: string }>()
    const bobSetBody = bobSet.json<{ id: string }>()

    const response = await injectAs(app, alice, {
      method: 'POST',
      url: '/evals',
      payload: {
        prompt_version_id: aliceVersionBody.id,
        test_set_id: bobSetBody.id,
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
      },
    })

    await app.close()

    expect(response.statusCode).toBe(404)
  })
})
