import pg from 'pg'
import { env } from '../config/env.js'
import { buildSearchPathOption, getRuntimeSchema } from './schema.js'

const { Pool } = pg

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  options: buildSearchPathOption(getRuntimeSchema(env.NODE_ENV)),
})

async function query<T>(sql: string, params: readonly unknown[] = []): Promise<T[]> {
  const result = await pool.query(sql, [...params])
  return result.rows as T[]
}

async function queryOne<T>(sql: string, params: readonly unknown[] = []): Promise<T | undefined> {
  const rows = await query<T>(sql, params)
  return rows[0]
}

async function end(): Promise<void> {
  await pool.end()
}

export interface DbClient {
  query<T>(sql: string, params?: readonly unknown[]): Promise<T[]>
  queryOne<T>(sql: string, params?: readonly unknown[]): Promise<T | undefined>
}

async function withClient<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()

  const scopedClient: DbClient = {
    async query<R>(sql: string, params: readonly unknown[] = []): Promise<R[]> {
      const result = await client.query(sql, [...params])
      return result.rows as R[]
    },
    async queryOne<R>(sql: string, params: readonly unknown[] = []): Promise<R | undefined> {
      const rows = await scopedClient.query<R>(sql, params)
      return rows[0]
    },
  }

  try {
    return await fn(scopedClient)
  } finally {
    client.release()
  }
}

export const db = {
  query,
  queryOne,
  end,
  withClient,
}
