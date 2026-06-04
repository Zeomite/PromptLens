import { describe, expect, test, vi } from 'vitest'
import { startServer } from '../../src/startup.js'

describe('startServer', () => {
  test('runs migrations before listening for requests', async () => {
    const calls: string[] = []
    const listen = vi.fn((): Promise<void> => {
      calls.push('listen')
      return Promise.resolve()
    })
    const logError = vi.fn()

    await startServer({
      port: 3001,
      host: '0.0.0.0',
      runMigrations: () => {
        calls.push('migrate')
        return Promise.resolve()
      },
      buildApp: () =>
        Promise.resolve({
          listen,
          log: {
            error: logError,
          },
        }),
      exit: vi.fn(),
    })

    expect(calls).toEqual(['migrate', 'listen'])
    expect(listen).toHaveBeenCalledWith({ port: 3001, host: '0.0.0.0' })
    expect(logError).not.toHaveBeenCalled()
  })
})
