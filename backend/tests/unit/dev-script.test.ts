import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'

describe('workspace dev script', () => {
  test('starts the eval worker with the API and frontend', async () => {
    const rootPackageJson = JSON.parse(
      await readFile(resolve(import.meta.dirname, '../../../package.json'), 'utf8'),
    ) as { scripts?: Record<string, string> }

    expect(rootPackageJson.scripts?.['dev']).toContain('pnpm --filter backend worker')
  })

  test('exposes production entrypoints for the API and eval worker', async () => {
    const backendPackageJson = JSON.parse(
      await readFile(resolve(import.meta.dirname, '../../package.json'), 'utf8'),
    ) as { scripts?: Record<string, string> }

    expect(backendPackageJson.scripts?.['start']).toBe('node dist/src/server.js')
    expect(backendPackageJson.scripts?.['start:worker']).toBe(
      'node dist/src/workers/eval.worker.js',
    )
  })

  test('exposes a single-instance Render start command', async () => {
    const backendPackageJson = JSON.parse(
      await readFile(resolve(import.meta.dirname, '../../package.json'), 'utf8'),
    ) as { scripts?: Record<string, string> }

    expect(backendPackageJson.scripts?.['start:render']).toBe('node dist/src/render-server.js')
  })
})
