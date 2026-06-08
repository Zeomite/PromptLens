import { env } from './config/env.js'
import { buildApp } from './app.js'
import { runMigrations } from './db/migrate.js'
import { registerFrontendRoutes } from './frontend/render-frontend.js'
import { startEvalWorker } from './workers/eval.worker.js'

try {
  await runMigrations()
  const worker = startEvalWorker()
  const app = await buildApp({ apiPrefix: '/api' })
  await registerFrontendRoutes(app)

  const shutdown = async (): Promise<void> => {
    await app.close()
    await worker.close()
  }

  process.once('SIGTERM', () => {
    void shutdown().finally(() => process.exit(0))
  })
  process.once('SIGINT', () => {
    void shutdown().finally(() => process.exit(0))
  })

  await app.listen({ port: env.PORT, host: '0.0.0.0' })
} catch (error) {
  console.error(error)
  process.exit(1)
}
