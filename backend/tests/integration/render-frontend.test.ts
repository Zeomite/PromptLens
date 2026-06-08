import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Fastify from 'fastify'
import { describe, expect, test } from 'vitest'
import { registerFrontendRoutes } from '../../src/frontend/render-frontend.js'

async function createFrontendFixture(): Promise<{
  clientDistPath: string
  serverEntryPath: string
}> {
  const root = await mkdtemp(join(tmpdir(), 'promptlens-render-frontend-'))
  const clientDistPath = join(root, 'client')
  const serverDistPath = join(root, 'server')

  await mkdir(join(clientDistPath, 'assets'), { recursive: true })
  await mkdir(serverDistPath, { recursive: true })
  await writeFile(join(clientDistPath, 'assets/app.css'), 'body { color: red; }')
  await writeFile(
    join(serverDistPath, 'server.js'),
    `export default {
      async fetch(request) {
        return new Response('SSR ' + new URL(request.url).pathname, {
          headers: { 'content-type': 'text/html; charset=utf-8' }
        })
      }
    }`,
  )

  return {
    clientDistPath,
    serverEntryPath: join(serverDistPath, 'server.js'),
  }
}

describe('Render frontend bridge', () => {
  test('serves built frontend assets and frontend SSR routes without handling API paths', async () => {
    const app = Fastify()
    await registerFrontendRoutes(app, await createFrontendFixture())

    const asset = await app.inject({ method: 'GET', url: '/assets/app.css' })
    const page = await app.inject({ method: 'GET', url: '/prompts' })
    const apiMiss = await app.inject({ method: 'GET', url: '/api/unknown' })

    await app.close()

    expect(asset.statusCode).toBe(200)
    expect(asset.headers['content-type']).toContain('text/css')
    expect(asset.body).toBe('body { color: red; }')
    expect(page.statusCode).toBe(200)
    expect(page.body).toBe('SSR /prompts')
    expect(apiMiss.statusCode).toBe(404)
  })
})
