import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { db } from '../../src/db/index.js'
import type { PromptRow, PromptVersionRow, TestSetRow, UserRow } from '../../src/types/db.types.js'
import { createTestUser, injectAs } from '../helpers/auth.js'

async function createEvalFixtures(user: UserRow): Promise<{
  prompt: PromptRow
  version: PromptVersionRow
  testSet: TestSetRow
}> {
  const prompt = await db.queryOne<PromptRow>(
    'INSERT INTO prompts (user_id, name, description) VALUES ($1, $2, $3) RETURNING *',
    [user.id, 'Classifier', null],
  )
  if (!prompt) {
    throw new Error('Failed to create prompt fixture')
  }

  const version = await db.queryOne<PromptVersionRow>(
    `INSERT INTO prompt_versions
      (prompt_id, version_number, system_prompt, user_prompt_template, provider, model)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [prompt.id, 1, 'Classify text.', 'Classify: {{input}}', 'openai', 'gpt-4o-mini'],
  )
  if (!version) {
    throw new Error('Failed to create prompt version fixture')
  }

  const testSet = await db.queryOne<TestSetRow>(
    'INSERT INTO test_sets (user_id, name, description) VALUES ($1, $2, $3) RETURNING *',
    [user.id, 'Classification cases', null],
  )
  if (!testSet) {
    throw new Error('Failed to create test set fixture')
  }

  return { prompt, version, testSet }
}

describe('eval routes', () => {
  test('POST /evals with valid body returns 201 and pending status', async () => {
    const user = await createTestUser('eval-create@example.com')
    const { version, testSet } = await createEvalFixtures(user)
    const app = await buildApp()

    const response = await injectAs(app, user, {
      method: 'POST',
      url: '/evals',
      payload: {
        prompt_version_id: version.id,
        test_set_id: testSet.id,
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
      },
    })

    await app.close()

    expect(response.statusCode).toBe(201)
    expect(response.json()).toMatchObject({
      prompt_version_id: version.id,
      test_set_id: testSet.id,
      status: 'pending',
    })
  })

  test('POST /evals with non-uuid prompt_version_id returns 400', async () => {
    const app = await buildApp()
    const user = await createTestUser('eval-validation@example.com')

    const response = await injectAs(app, user, {
      method: 'POST',
      url: '/evals',
      payload: {
        prompt_version_id: 'not-a-uuid',
        test_set_id: '00000000-0000-0000-0000-000000000000',
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
      },
    })

    await app.close()

    expect(response.statusCode).toBe(400)
  })

  test('GET /evals/:id returns status and aggregate scores', async () => {
    const user = await createTestUser('eval-status@example.com')
    const { version, testSet } = await createEvalFixtures(user)
    const evalRun = await db.queryOne<{ id: string }>(
      `INSERT INTO eval_runs (user_id, prompt_version_id, test_set_id, judge_provider, judge_model)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [user.id, version.id, testSet.id, 'openai', 'gpt-4o-mini'],
    )
    if (!evalRun) {
      throw new Error('Failed to create eval run fixture')
    }

    const app = await buildApp()

    const response = await injectAs(app, user, {
      method: 'GET',
      url: `/evals/${evalRun.id}`,
    })

    await app.close()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      id: evalRun.id,
      status: 'pending',
      summary: {
        total_results: 0,
        passed_results: 0,
        pass_rate: null,
      },
    })
  })
})
