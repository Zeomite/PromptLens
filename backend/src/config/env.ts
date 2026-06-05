import 'dotenv/config'
import { z } from 'zod'

const rawEnv =
  process.env['NODE_ENV'] === 'test'
    ? {
        ...process.env,
        DATABASE_URL: process.env['DATABASE_URL_TEST'] ?? process.env['DATABASE_URL'],
      }
    : process.env

const optionalApiKey = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().min(1).optional(),
)

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  DATABASE_URL_TEST: z.string().url().optional(),
  REDIS_URL: z.string().url(),
  OPENAI_API_KEY: optionalApiKey,
  ANTHROPIC_API_KEY: optionalApiKey,
  GEMINI_API_KEY: optionalApiKey,
  GROQ_API_KEY: optionalApiKey,
  GOOGLE_OAUTH_CLIENT_ID: optionalApiKey,
  GOOGLE_OAUTH_CLIENT_SECRET: optionalApiKey,
  GOOGLE_OAUTH_REDIRECT_URI: optionalApiKey,
  SESSION_COOKIE_NAME: z.string().min(1).default('promptlens_session'),
  SESSION_SECRET: z.string().min(32).default('promptlens-dev-session-secret-change-me'),
  FRONTEND_URL: z.string().url().default('http://localhost:8080'),
  PORT: z.coerce.number().default(3001),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
})

export type Env = z.infer<typeof envSchema>

const parsed = envSchema.safeParse(rawEnv)

if (!parsed.success) {
  console.error('Invalid environment variables:')
  console.error(parsed.error.flatten().fieldErrors)
  process.exit(1)
}

export const env: Env = parsed.data
