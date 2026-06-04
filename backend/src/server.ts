import { env } from './config/env.js'
import { buildApp } from './app.js'
import { runMigrations } from './db/migrate.js'
import { startServer } from './startup.js'

await startServer({
  port: env.PORT,
  host: '0.0.0.0',
  runMigrations,
  buildApp,
  exit: (code) => process.exit(code),
})
