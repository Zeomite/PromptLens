import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { createTestUser, injectAs } from '../helpers/auth.js'

describe('prompt ownership', () => {
  test('requires authentication for prompt routes', async () => {
    const app = await buildApp()

    const response = await app.inject({ method: 'GET', url: '/prompts' })

    await app.close()

    expect(response.statusCode).toBe(401)
  })

  test('lists only prompts owned by the current user', async () => {
    const app = await buildApp()
    const alice = await createTestUser('alice@example.com')
    const bob = await createTestUser('bob@example.com')

    await injectAs(app, alice, {
      method: 'POST',
      url: '/prompts',
      payload: { name: 'Alice prompt' },
    })
    await injectAs(app, bob, {
      method: 'POST',
      url: '/prompts',
      payload: { name: 'Bob prompt' },
    })

    const response = await injectAs(app, alice, { method: 'GET', url: '/prompts' })

    await app.close()

    expect(response.statusCode).toBe(200)
    const prompts = response.json<Array<{ name: string }>>()
    expect(prompts).toHaveLength(1)
    expect(prompts[0]?.name).toBe('Alice prompt')
  })

  test('returns 404 when reading another user prompt', async () => {
    const app = await buildApp()
    const alice = await createTestUser('alice-read@example.com')
    const bob = await createTestUser('bob-read@example.com')

    const created = await injectAs(app, bob, {
      method: 'POST',
      url: '/prompts',
      payload: { name: 'Bob private prompt' },
    })
    const createdBody = created.json<{ id: string }>()

    const response = await injectAs(app, alice, {
      method: 'GET',
      url: `/prompts/${createdBody.id}`,
    })

    await app.close()

    expect(response.statusCode).toBe(404)
  })
})
