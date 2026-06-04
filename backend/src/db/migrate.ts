import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { env } from '../config/env.js'
import { db, type DbClient } from './index.js'
import { getRuntimeSchema, quoteIdentifier } from './schema.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

async function ensureMigrationsTable(client: DbClient): Promise<void> {
  await client.query(`CREATE SCHEMA IF NOT EXISTS ${quoteIdentifier(getRuntimeSchema(env.NODE_ENV))}`)
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)
}

async function hasMigrationRun(client: DbClient, filename: string): Promise<boolean> {
  const row = await client.queryOne<{ filename: string }>(
    'SELECT filename FROM schema_migrations WHERE filename = $1',
    [filename],
  )
  return Boolean(row)
}

export async function runMigrations(): Promise<void> {
  const schema = getRuntimeSchema(env.NODE_ENV)
  const lockKey = `promptlens:migrations:${schema}`

  await db.withClient(async (client) => {
    await client.query('SELECT pg_advisory_lock(hashtext($1))', [lockKey])

    try {
      await ensureMigrationsTable(client)

      const migrationsDir = path.join(__dirname, 'migrations')
      const files = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort()

      for (const file of files) {
        if (await hasMigrationRun(client, file)) {
          continue
        }

        const sql = await readFile(path.join(migrationsDir, file), 'utf8')
        await client.query('BEGIN')
        try {
          await client.query(sql)
          await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file])
          await client.query('COMMIT')
          console.warn(`Applied migration ${file}`)
        } catch (error) {
          await client.query('ROLLBACK')
          throw error
        }
      }
    } finally {
      await client.query('SELECT pg_advisory_unlock(hashtext($1))', [lockKey])
    }
  })
}

if (import.meta.url === `file://${process.argv[1] ?? ''}`) {
  runMigrations()
    .catch((error: unknown) => {
      console.error(error)
      process.exitCode = 1
    })
    .finally(() => {
      void db.end()
    })
}
