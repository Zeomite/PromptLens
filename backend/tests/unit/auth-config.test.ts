import { describe, expect, test } from 'vitest'
import { env } from '../../src/config/env.js'

describe('auth environment defaults', () => {
  test('uses local-safe session and frontend defaults in tests', () => {
    expect(env.SESSION_COOKIE_NAME).toBe('promptlens_session')
    expect(env.FRONTEND_URL).toBe('http://localhost:8080')
    expect(env.SESSION_SECRET.length).toBeGreaterThanOrEqual(32)
  })
})
