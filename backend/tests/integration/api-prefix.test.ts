import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'

describe('API prefix mode', () => {
  test('mounts backend routes under the configured API prefix', async () => {
    const app = await buildApp({ apiPrefix: '/api' })

    const prefixed = await app.inject({ method: 'GET', url: '/api/providers' })
    const unprefixed = await app.inject({ method: 'GET', url: '/providers' })

    await app.close()

    expect(prefixed.statusCode).toBe(200)
    expect(unprefixed.statusCode).toBe(404)
  })
})
