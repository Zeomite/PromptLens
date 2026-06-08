import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import sensible from '@fastify/sensible'
import Fastify, { type FastifyInstance } from 'fastify'
import { authRoutes } from './routes/auth.js'
import { evalRoutes } from './routes/evals.js'
import { improvePromptRoutes } from './routes/improve-prompt.js'
import { promptRoutes } from './routes/prompts.js'
import { providerRoutes } from './routes/providers.js'
import { testSetRoutes } from './routes/test-sets.js'
import { versionRoutes } from './routes/versions.js'

export interface BuildAppOptions {
  apiPrefix?: string
}

async function registerApiRoutes(app: FastifyInstance): Promise<void> {
  app.get('/health', () => {
    return { status: 'ok', timestamp: new Date().toISOString() }
  })

  await app.register(authRoutes)
  await app.register(promptRoutes)
  await app.register(versionRoutes)
  await app.register(testSetRoutes)
  await app.register(evalRoutes)
  await app.register(improvePromptRoutes)
  await app.register(providerRoutes)
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: true,
  })

  await app.register(cors, {
    origin: true,
    credentials: true,
  })
  await app.register(helmet)
  await app.register(sensible)

  if (options.apiPrefix) {
    await app.register(registerApiRoutes, { prefix: options.apiPrefix })
  } else {
    await registerApiRoutes(app)
  }

  return app
}
