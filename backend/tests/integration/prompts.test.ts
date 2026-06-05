import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { createTestUser, injectAs } from '../helpers/auth.js'

describe('prompt routes', () => {
  test('POST /prompts with valid body returns 201 and prompt row', async () => {
    const app = await buildApp()
    const user = await createTestUser('prompt-create@example.com')

    const response = await injectAs(app, user, {
      method: 'POST',
      url: '/prompts',
      payload: {
        name: 'Summarizer',
        description: 'Summarizes customer tickets',
      },
    })

    await app.close()

    expect(response.statusCode).toBe(201)
    expect(response.json()).toMatchObject({
      name: 'Summarizer',
      description: 'Summarizes customer tickets',
    })
  })

  test('POST /prompts missing name returns 400 validation error', async () => {
    const app = await buildApp()
    const user = await createTestUser('prompt-validation@example.com')

    const response = await injectAs(app, user, {
      method: 'POST',
      url: '/prompts',
      payload: {
        description: 'No name',
      },
    })

    await app.close()

    expect(response.statusCode).toBe(400)
    expect(response.json()).toHaveProperty('error')
  })

  test('GET /prompts returns 200 and an array', async () => {
    const app = await buildApp()
    const user = await createTestUser('prompt-list@example.com')

    const response = await injectAs(app, user, {
      method: 'GET',
      url: '/prompts',
    })

    await app.close()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([])
  })

  test('GET /prompts includes latest version provider metadata for filtering', async () => {
    const app = await buildApp()
    const user = await createTestUser('prompt-metadata@example.com')

    const firstPrompt = await injectAs(app, user, {
      method: 'POST',
      url: '/prompts',
      payload: { name: 'Classifier', description: 'Classifies tickets' },
    })
    const secondPrompt = await injectAs(app, user, {
      method: 'POST',
      url: '/prompts',
      payload: { name: 'Summarizer', description: 'Summarizes tickets' },
    })
    const firstPromptBody = firstPrompt.json<{ id: string }>()
    const secondPromptBody = secondPrompt.json<{ id: string }>()

    await injectAs(app, user, {
      method: 'POST',
      url: `/prompts/${firstPromptBody.id}/versions`,
      payload: {
        system_prompt: 'Classify tickets.',
        user_prompt_template: 'Ticket: {{input}}',
        provider: 'openai',
        model: 'gpt-4o-mini',
      },
    })
    await injectAs(app, user, {
      method: 'POST',
      url: `/prompts/${firstPromptBody.id}/versions`,
      payload: {
        system_prompt: 'Classify tickets with stricter labels.',
        user_prompt_template: 'Ticket: {{input}}',
        provider: 'groq',
        model: 'llama-3.1-8b-instant',
      },
    })
    await injectAs(app, user, {
      method: 'POST',
      url: `/prompts/${secondPromptBody.id}/versions`,
      payload: {
        system_prompt: 'Summarize tickets.',
        user_prompt_template: 'Ticket: {{input}}',
        provider: 'gemini',
        model: 'gemini-2.5-flash',
      },
    })

    const response = await injectAs(app, user, {
      method: 'GET',
      url: '/prompts',
    })

    await app.close()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'Classifier',
          latest_version_number: 2,
          latest_provider: 'groq',
          latest_model: 'llama-3.1-8b-instant',
        }),
        expect.objectContaining({
          name: 'Summarizer',
          latest_version_number: 1,
          latest_provider: 'gemini',
          latest_model: 'gemini-2.5-flash',
        }),
      ]),
    )
  })

  test('GET /prompts/:id unknown id returns 404', async () => {
    const app = await buildApp()
    const user = await createTestUser('prompt-unknown@example.com')

    const response = await injectAs(app, user, {
      method: 'GET',
      url: '/prompts/00000000-0000-0000-0000-000000000000',
    })

    await app.close()

    expect(response.statusCode).toBe(404)
  })

  test('PATCH /prompts/:id updates prompt metadata', async () => {
    const app = await buildApp()
    const user = await createTestUser('prompt-update@example.com')

    const created = await injectAs(app, user, {
      method: 'POST',
      url: '/prompts',
      payload: {
        name: 'Old name',
        description: 'Old description',
      },
    })
    const createdBody = created.json<{ id: string }>()

    const response = await injectAs(app, user, {
      method: 'PATCH',
      url: `/prompts/${createdBody.id}`,
      payload: {
        name: 'New name',
        description: 'New description',
      },
    })

    await app.close()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      id: createdBody.id,
      name: 'New name',
      description: 'New description',
    })
  })

  test('PATCH /prompts/:id unknown id returns 404', async () => {
    const app = await buildApp()
    const user = await createTestUser('prompt-patch-unknown@example.com')

    const response = await injectAs(app, user, {
      method: 'PATCH',
      url: '/prompts/00000000-0000-0000-0000-000000000000',
      payload: {
        name: 'New name',
      },
    })

    await app.close()

    expect(response.statusCode).toBe(404)
  })
})
