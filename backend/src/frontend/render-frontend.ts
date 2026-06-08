import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

interface FrontendServer {
  default: {
    fetch(
      request: Request,
      env: Record<string, unknown>,
      context: Record<string, unknown>,
    ): Promise<Response>
  }
}

export interface FrontendPaths {
  clientDistPath: string
  serverEntryPath: string
}

function contentTypeFor(path: string): string {
  if (path.endsWith('.css')) return 'text/css; charset=utf-8'
  if (path.endsWith('.js')) return 'text/javascript; charset=utf-8'
  if (path.endsWith('.json')) return 'application/json; charset=utf-8'
  if (path.endsWith('.svg')) return 'image/svg+xml'
  if (path.endsWith('.png')) return 'image/png'
  if (path.endsWith('.jpg') || path.endsWith('.jpeg')) return 'image/jpeg'
  if (path.endsWith('.webp')) return 'image/webp'
  if (path.endsWith('.woff2')) return 'font/woff2'
  return 'application/octet-stream'
}

function resolveFrontendDistPath(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url))
  const candidates = [
    resolve(currentDir, '../../../../frontend/dist'),
    resolve(currentDir, '../../../frontend/dist'),
  ]

  const distPath = candidates.find((candidate) => existsSync(candidate))
  if (!distPath) {
    throw new Error('frontend/dist was not found. Build the frontend before starting Render mode.')
  }

  return distPath
}

export function getDefaultFrontendPaths(): FrontendPaths {
  const distPath = resolveFrontendDistPath()
  return {
    clientDistPath: resolve(distPath, 'client'),
    serverEntryPath: resolve(distPath, 'server/server.js'),
  }
}

function getRequestOrigin(req: FastifyRequest): string {
  const forwardedProtocol = req.headers['x-forwarded-proto']
  const protocol =
    typeof forwardedProtocol === 'string' ? forwardedProtocol.split(',')[0]?.trim() : undefined
  const host = req.headers.host ?? 'localhost'
  return `${protocol || 'http'}://${host}`
}

function toFetchHeaders(req: FastifyRequest): Headers {
  const headers = new Headers()
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item)
      }
    } else if (value !== undefined) {
      headers.set(key, String(value))
    }
  }
  return headers
}

async function sendFetchResponse(reply: FastifyReply, response: Response): Promise<void> {
  reply.status(response.status)
  response.headers.forEach((value, key) => {
    reply.header(key, value)
  })

  const body = Buffer.from(await response.arrayBuffer())
  reply.send(body)
}

export async function registerFrontendRoutes(
  app: FastifyInstance,
  paths: FrontendPaths = getDefaultFrontendPaths(),
): Promise<void> {
  const assetsPath = resolve(paths.clientDistPath, 'assets')
  const serverModule = (await import(pathToFileURL(paths.serverEntryPath).href)) as FrontendServer

  app.get<{ Params: { '*': string } }>('/assets/*', async (req, reply) => {
    const requestedPath = decodeURIComponent(req.params['*'])
    const filePath = resolve(assetsPath, requestedPath)
    if (!filePath.startsWith(`${assetsPath}${sep}`)) {
      return reply.status(404).send({ error: 'Not Found' })
    }

    try {
      const file = await readFile(filePath)
      return reply.type(contentTypeFor(filePath)).send(file)
    } catch {
      return reply.status(404).send({ error: 'Not Found' })
    }
  })

  app.get('/*', async (req, reply) => {
    if (req.url === '/api' || req.url.startsWith('/api/')) {
      return reply.status(404).send({ error: 'Not Found' })
    }

    const request = new Request(`${getRequestOrigin(req)}${req.url}`, {
      method: req.method,
      headers: toFetchHeaders(req),
    })
    const response = await serverModule.default.fetch(request, {}, {})
    return sendFetchResponse(reply, response)
  })
}
