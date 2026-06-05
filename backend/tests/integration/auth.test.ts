import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { createTestUser, injectAs } from '../helpers/auth.js'

describe('auth routes', () => {
  test('GET /auth/me returns 401 without a session', async () => {
    const app = await buildApp()

    const response = await app.inject({ method: 'GET', url: '/auth/me' })

    await app.close()

    expect(response.statusCode).toBe(401)
  })

  test('GET /auth/me returns the current user with a valid session', async () => {
    const app = await buildApp()
    const user = await createTestUser('me@example.com')

    const response = await injectAs(app, user, { method: 'GET', url: '/auth/me' })

    await app.close()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      id: user.id,
      email: 'me@example.com',
      name: 'me',
    })
  })

  test('POST /auth/logout clears the session cookie', async () => {
    const app = await buildApp()
    const user = await createTestUser('logout@example.com')

    const response = await injectAs(app, user, { method: 'POST', url: '/auth/logout' })

    await app.close()

    expect(response.statusCode).toBe(204)
    expect(response.headers['set-cookie']).toContain('promptlens_session=')
    expect(response.headers['set-cookie']).toContain('Max-Age=0')
  })
})
