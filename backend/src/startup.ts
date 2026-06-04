import type { FastifyBaseLogger } from 'fastify'

interface StartableApp {
  listen(options: { port: number; host: string }): Promise<string | void>
  log: Pick<FastifyBaseLogger, 'error'>
}

export interface StartServerDeps {
  port: number
  host: string
  runMigrations: () => Promise<void>
  buildApp: () => Promise<StartableApp>
  exit: (code: number) => void
}

export async function startServer({
  port,
  host,
  runMigrations,
  buildApp,
  exit,
}: StartServerDeps): Promise<void> {
  let app: StartableApp | undefined

  try {
    await runMigrations()
    app = await buildApp()
    await app.listen({ port, host })
  } catch (error) {
    if (app) {
      app.log.error(error)
    } else {
      console.error(error)
    }
    exit(1)
  }
}
