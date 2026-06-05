import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { createTestUser, injectAs } from '../helpers/auth.js'

describe('test set ownership', () => {
  test('lists only test sets owned by the current user', async () => {
    const app = await buildApp()
    const alice = await createTestUser('sets-alice@example.com')
    const bob = await createTestUser('sets-bob@example.com')

    await injectAs(app, alice, {
      method: 'POST',
      url: '/test-sets',
      payload: { name: 'Alice set' },
    })
    await injectAs(app, bob, {
      method: 'POST',
      url: '/test-sets',
      payload: { name: 'Bob set' },
    })

    const response = await injectAs(app, alice, { method: 'GET', url: '/test-sets' })

    await app.close()

    expect(response.statusCode).toBe(200)
    const testSets = response.json<Array<{ name: string }>>()
    expect(testSets).toHaveLength(1)
    expect(testSets[0]?.name).toBe('Alice set')
  })

  test('returns 404 when adding cases to another user test set', async () => {
    const app = await buildApp()
    const alice = await createTestUser('case-alice@example.com')
    const bob = await createTestUser('case-bob@example.com')

    const bobSet = await injectAs(app, bob, {
      method: 'POST',
      url: '/test-sets',
      payload: { name: 'Bob set' },
    })
    const bobSetBody = bobSet.json<{ id: string }>()

    const response = await injectAs(app, alice, {
      method: 'POST',
      url: `/test-sets/${bobSetBody.id}/cases`,
      payload: { input: 'hello', expected_output: 'world' },
    })

    await app.close()

    expect(response.statusCode).toBe(404)
  })
})
