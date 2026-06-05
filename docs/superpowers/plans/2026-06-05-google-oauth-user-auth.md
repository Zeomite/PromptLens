# Google OAuth User Auth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Google OAuth login and make PromptLens data visible only to the authenticated owner.

**Architecture:** The backend owns OAuth, sessions, cookies, and authorization. Users authenticate with Google, the backend stores local users and hashed opaque sessions, and the frontend only checks `/auth/me` and sends cookies with requests. Prompt versions, test cases, and eval results inherit access through prompts, test sets, and eval runs.

**Tech Stack:** Fastify, PostgreSQL, BullMQ, Google OAuth via `google-auth-library`, Node `crypto`, React, TanStack Query, TanStack Router, Vitest.

---

## File Structure

- Create `backend/src/auth/session.ts`: session token creation, hashing, lookup, deletion.
- Create `backend/src/auth/cookies.ts`: cookie parse/serialize helpers for the session and OAuth state cookies.
- Create `backend/src/auth/google.ts`: Google OAuth URL, token exchange, and ID-token verification.
- Create `backend/src/auth/request.ts`: current-user loading and `requireUser()` helper.
- Create `backend/src/routes/auth.ts`: `/auth/google/start`, `/auth/google/callback`, `/auth/me`, `/auth/logout`.
- Create `backend/src/db/migrations/003_add_auth_and_ownership.sql`: users, sessions, and ownership columns.
- Create `backend/tests/helpers/auth.ts`: integration-test helper for authenticated requests.
- Create `backend/tests/integration/auth.test.ts`: auth/session route coverage.
- Modify `backend/src/config/env.ts`: Google OAuth, frontend URL, session cookie config.
- Modify `backend/src/types/db.types.ts`: user/session/user_id row types.
- Modify `backend/src/types/api.types.ts`: authenticated user response type.
- Modify `backend/src/app.ts`: register auth routes and CORS credentials.
- Modify `backend/src/routes/prompts.ts`: protect prompt CRUD and scope by user.
- Modify `backend/src/routes/versions.ts`: protect version routes through prompt ownership.
- Modify `backend/src/routes/test-sets.ts`: protect test set/case routes and scope by user.
- Modify `backend/src/routes/evals.ts`: protect eval create/status/results and scope by user.
- Modify `backend/src/routes/improve-prompt.ts`: protect improve routes through test-set ownership.
- Modify `backend/tests/setup.ts`: truncate auth tables and seed isolated data through helpers.
- Modify existing backend integration tests to use authenticated inject helpers.
- Modify `frontend/src/types/api.types.ts`: add `AuthUser`.
- Modify `frontend/src/api/client.ts`: send `credentials: "include"` and surface 401.
- Modify `frontend/src/api/index.ts`: add auth API methods and credentialed improve stream.
- Create `frontend/src/components/AuthGate.tsx`: workspace/sign-in gate.
- Modify `frontend/src/components/Sidebar.tsx`: show current user and logout action.
- Modify `frontend/src/routes/__root.tsx`: wrap workspace in `AuthGate`.
- Modify `backend/.env.example`: document Google OAuth and session env vars.

---

### Task 1: Add Auth Dependency And Environment Configuration

**Files:**

- Modify: `backend/package.json`
- Modify: `backend/src/config/env.ts`
- Modify: `backend/.env.example`
- Test: `backend/tests/unit/auth-config.test.ts`

- [ ] **Step 1: Install Google auth dependency**

Run:

```bash
./node_modules/.bin/pnpm --filter backend add google-auth-library
```

Expected: `backend/package.json` gains `google-auth-library` and `pnpm-lock.yaml` updates.

- [ ] **Step 2: Write failing config test**

Create `backend/tests/unit/auth-config.test.ts`:

```ts
import { describe, expect, test } from 'vitest'
import { env } from '../../src/config/env.js'

describe('auth environment defaults', () => {
  test('uses local-safe session and frontend defaults in tests', () => {
    expect(env.SESSION_COOKIE_NAME).toBe('promptlens_session')
    expect(env.FRONTEND_URL).toBe('http://localhost:8081')
    expect(env.SESSION_SECRET.length).toBeGreaterThanOrEqual(32)
  })
})
```

- [ ] **Step 3: Run test to verify it fails**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/unit/auth-config.test.ts
```

Expected: FAIL because `SESSION_COOKIE_NAME`, `FRONTEND_URL`, or `SESSION_SECRET` is not in `env`.

- [ ] **Step 4: Update env schema**

Modify `backend/src/config/env.ts` so `envSchema` includes:

```ts
  GOOGLE_OAUTH_CLIENT_ID: optionalApiKey,
  GOOGLE_OAUTH_CLIENT_SECRET: optionalApiKey,
  GOOGLE_OAUTH_REDIRECT_URI: optionalApiKey,
  SESSION_COOKIE_NAME: z.string().min(1).default('promptlens_session'),
  SESSION_SECRET: z.string().min(32).default('promptlens-dev-session-secret-change-me'),
  FRONTEND_URL: z.string().url().default('http://localhost:8081'),
```

Do not require Google OAuth variables at process startup. Missing Google config should produce a route-level error only when `/auth/google/start` is used.

- [ ] **Step 5: Update env example**

Add to `backend/.env.example`:

```dotenv
GOOGLE_OAUTH_CLIENT_ID=
GOOGLE_OAUTH_CLIENT_SECRET=
GOOGLE_OAUTH_REDIRECT_URI=http://localhost:3001/auth/google/callback
SESSION_COOKIE_NAME=promptlens_session
SESSION_SECRET=replace-with-at-least-32-random-characters
FRONTEND_URL=http://localhost:8081
```

- [ ] **Step 6: Run test to verify it passes**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/unit/auth-config.test.ts
```

Expected: PASS.

---

### Task 2: Add Auth And Ownership Schema

**Files:**

- Create: `backend/src/db/migrations/003_add_auth_and_ownership.sql`
- Modify: `backend/src/types/db.types.ts`
- Modify: `backend/tests/setup.ts`
- Test: `backend/tests/integration/auth-schema.test.ts`

- [ ] **Step 1: Write failing schema test**

Create `backend/tests/integration/auth-schema.test.ts`:

```ts
import { describe, expect, test } from 'vitest'
import { db } from '../../src/db/index.js'

describe('auth schema', () => {
  test('creates users, sessions, and owner columns', async () => {
    const user = await db.queryOne<{ id: string }>(
      `INSERT INTO users (google_sub, email, name, avatar_url)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      ['google-user-1', 'user@example.com', 'User One', null],
    )

    expect(user?.id).toEqual(expect.any(String))

    const prompt = await db.queryOne<{ user_id: string }>(
      'INSERT INTO prompts (user_id, name, description) VALUES ($1, $2, $3) RETURNING user_id',
      [user!.id, 'Owned prompt', null],
    )

    const testSet = await db.queryOne<{ user_id: string }>(
      'INSERT INTO test_sets (user_id, name, description) VALUES ($1, $2, $3) RETURNING user_id',
      [user!.id, 'Owned set', null],
    )

    expect(prompt?.user_id).toBe(user!.id)
    expect(testSet?.user_id).toBe(user!.id)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/integration/auth-schema.test.ts
```

Expected: FAIL because `users` does not exist.

- [ ] **Step 3: Add migration**

Create `backend/src/db/migrations/003_add_auth_and_ownership.sql`:

```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO users (id, google_sub, email, name, avatar_url)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'promptlens-dev-owner',
  'dev@promptlens.local',
  'PromptLens Dev Owner',
  NULL
)
ON CONFLICT (google_sub) DO NOTHING;

ALTER TABLE prompts ADD COLUMN user_id UUID REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE test_sets ADD COLUMN user_id UUID REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE eval_runs ADD COLUMN user_id UUID REFERENCES users(id) ON DELETE CASCADE;

UPDATE prompts
   SET user_id = '00000000-0000-0000-0000-000000000001'
 WHERE user_id IS NULL;

UPDATE test_sets
   SET user_id = '00000000-0000-0000-0000-000000000001'
 WHERE user_id IS NULL;

UPDATE eval_runs ev
   SET user_id = COALESCE(p.user_id, ts.user_id, '00000000-0000-0000-0000-000000000001')
  FROM prompt_versions pv
  LEFT JOIN prompts p ON p.id = pv.prompt_id
  LEFT JOIN test_sets ts ON ts.id = ev.test_set_id
 WHERE ev.prompt_version_id = pv.id
   AND ev.user_id IS NULL;

UPDATE eval_runs
   SET user_id = '00000000-0000-0000-0000-000000000001'
 WHERE user_id IS NULL;

ALTER TABLE prompts ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE test_sets ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE eval_runs ALTER COLUMN user_id SET NOT NULL;

CREATE INDEX idx_prompts_user_created ON prompts(user_id, created_at DESC);
CREATE INDEX idx_test_sets_user_created ON test_sets(user_id, created_at DESC);
CREATE INDEX idx_eval_runs_user_created ON eval_runs(user_id, created_at DESC);
CREATE INDEX idx_sessions_token_hash ON sessions(token_hash);
CREATE INDEX idx_sessions_expires_at ON sessions(expires_at);
```

- [ ] **Step 4: Update DB row types**

Add to `backend/src/types/db.types.ts`:

```ts
export interface UserRow {
  id: string
  google_sub: string
  email: string
  name: string | null
  avatar_url: string | null
  created_at: Date
  updated_at: Date
}

export interface SessionRow {
  id: string
  user_id: string
  token_hash: string
  expires_at: Date
  created_at: Date
}
```

Add `user_id: string` to `PromptRow`, `TestSetRow`, and `EvalRunRow`.

- [ ] **Step 5: Update integration cleanup**

Modify `backend/tests/setup.ts` truncate SQL:

```ts
await db.query(`
    TRUNCATE eval_results, eval_runs, test_cases, test_sets,
             prompt_versions, prompts, sessions, users RESTART IDENTITY CASCADE
  `)
```

- [ ] **Step 6: Run schema test**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/integration/auth-schema.test.ts
```

Expected: PASS.

---

### Task 3: Build Session And Cookie Primitives

**Files:**

- Create: `backend/src/auth/session.ts`
- Create: `backend/src/auth/cookies.ts`
- Test: `backend/tests/integration/session.test.ts`

- [ ] **Step 1: Write failing session test**

Create `backend/tests/integration/session.test.ts`:

```ts
import { describe, expect, test } from 'vitest'
import { createSession, deleteSession, getSessionUser } from '../../src/auth/session.js'
import { db } from '../../src/db/index.js'
import type { UserRow } from '../../src/types/db.types.js'

async function createUser(email: string): Promise<UserRow> {
  const user = await db.queryOne<UserRow>(
    `INSERT INTO users (google_sub, email, name, avatar_url)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [`google-${email}`, email, 'Session User', null],
  )
  if (!user) throw new Error('Failed to create user')
  return user
}

describe('sessions', () => {
  test('creates, resolves, and deletes an opaque session', async () => {
    const user = await createUser('session@example.com')
    const session = await createSession(user.id)

    expect(session.token).toEqual(expect.any(String))
    expect(session.token).not.toContain(user.id)

    const resolved = await getSessionUser(session.token)
    expect(resolved?.id).toBe(user.id)

    await deleteSession(session.token)

    const deleted = await getSessionUser(session.token)
    expect(deleted).toBeNull()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/integration/session.test.ts
```

Expected: FAIL because `src/auth/session.ts` does not exist.

- [ ] **Step 3: Implement session service**

Create `backend/src/auth/session.ts`:

```ts
import { createHash, randomBytes } from 'node:crypto'
import { env } from '../config/env.js'
import { db } from '../db/index.js'
import type { UserRow } from '../types/db.types.js'

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

export interface CreatedSession {
  token: string
  expiresAt: Date
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(`${env.SESSION_SECRET}:${token}`).digest('hex')
}

export async function createSession(userId: string): Promise<CreatedSession> {
  const token = randomBytes(32).toString('base64url')
  const tokenHash = hashSessionToken(token)
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS)

  await db.query('INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)', [
    userId,
    tokenHash,
    expiresAt,
  ])

  return { token, expiresAt }
}

export async function getSessionUser(token: string | undefined): Promise<UserRow | null> {
  if (!token) return null

  const user = await db.queryOne<UserRow>(
    `SELECT u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1
        AND s.expires_at > NOW()`,
    [hashSessionToken(token)],
  )

  return user ?? null
}

export async function deleteSession(token: string | undefined): Promise<void> {
  if (!token) return

  await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashSessionToken(token)])
}
```

- [ ] **Step 4: Implement cookie helpers**

Create `backend/src/auth/cookies.ts`:

```ts
import { env } from '../config/env.js'

export const OAUTH_STATE_COOKIE = 'promptlens_oauth_state'

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  if (!header) return {}

  return Object.fromEntries(
    header
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const index = part.indexOf('=')
        if (index === -1) return [part, '']
        return [part.slice(0, index), decodeURIComponent(part.slice(index + 1))]
      }),
  )
}

export function getSessionCookie(header: string | undefined): string | undefined {
  return parseCookieHeader(header)[env.SESSION_COOKIE_NAME]
}

export function serializeCookie(
  name: string,
  value: string,
  options: { maxAge?: number; expires?: Date; httpOnly?: boolean } = {},
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'SameSite=Lax']

  if (options.httpOnly ?? true) parts.push('HttpOnly')
  if (env.NODE_ENV === 'production') parts.push('Secure')
  if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`)
  if (options.expires) parts.push(`Expires=${options.expires.toUTCString()}`)

  return parts.join('; ')
}

export function clearCookie(name: string): string {
  return serializeCookie(name, '', { maxAge: 0, expires: new Date(0) })
}
```

- [ ] **Step 5: Run session test**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/integration/session.test.ts
```

Expected: PASS.

---

### Task 4: Add Auth Routes And Request User Helper

**Files:**

- Create: `backend/src/auth/request.ts`
- Create: `backend/src/auth/google.ts`
- Create: `backend/src/routes/auth.ts`
- Modify: `backend/src/app.ts`
- Modify: `backend/src/types/api.types.ts`
- Test: `backend/tests/helpers/auth.ts`
- Test: `backend/tests/integration/auth.test.ts`

- [ ] **Step 1: Write failing auth route tests**

Create `backend/tests/helpers/auth.ts`:

```ts
import type { FastifyInstance, LightMyRequestResponse } from 'fastify'
import { env } from '../../src/config/env.js'
import { createSession } from '../../src/auth/session.js'
import { db } from '../../src/db/index.js'
import type { UserRow } from '../../src/types/db.types.js'

export async function createTestUser(email = 'user@example.com'): Promise<UserRow> {
  const user = await db.queryOne<UserRow>(
    `INSERT INTO users (google_sub, email, name, avatar_url)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [`google-${email}`, email, email.split('@')[0], null],
  )
  if (!user) throw new Error('Failed to create test user')
  return user
}

export async function authCookieFor(userId: string): Promise<string> {
  const session = await createSession(userId)
  return `${env.SESSION_COOKIE_NAME}=${encodeURIComponent(session.token)}`
}

export async function injectAs(
  app: FastifyInstance,
  user: UserRow,
  options: Parameters<FastifyInstance['inject']>[0],
): Promise<LightMyRequestResponse> {
  const cookie = await authCookieFor(user.id)
  return app.inject({
    ...options,
    headers: {
      ...(options.headers ?? {}),
      cookie,
    },
  })
}
```

Create `backend/tests/integration/auth.test.ts`:

```ts
import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { createTestUser, injectAs } from '../helpers/auth.js'

describe('auth routes', () => {
  test('GET /auth/me returns 401 without a session', async () => {
    const app = await buildApp()

    const response = await app.inject({ method: 'GET', url: '/auth/me' })

    await app.close()

    expect(response.statusCode).toBe(401)
  })

  test('GET /auth/me returns the current user with a valid session', async () => {
    const app = await buildApp()
    const user = await createTestUser('me@example.com')

    const response = await injectAs(app, user, { method: 'GET', url: '/auth/me' })

    await app.close()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      id: user.id,
      email: 'me@example.com',
      name: 'me',
    })
  })

  test('POST /auth/logout clears the session cookie', async () => {
    const app = await buildApp()
    const user = await createTestUser('logout@example.com')

    const response = await injectAs(app, user, { method: 'POST', url: '/auth/logout' })

    await app.close()

    expect(response.statusCode).toBe(204)
    expect(response.headers['set-cookie']).toContain('promptlens_session=')
    expect(response.headers['set-cookie']).toContain('Max-Age=0')
  })
})
```

- [ ] **Step 2: Run auth tests to verify failure**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/integration/auth.test.ts
```

Expected: FAIL because auth routes do not exist.

- [ ] **Step 3: Add authenticated user response type**

Add to `backend/src/types/api.types.ts`:

```ts
export interface AuthUserResponse {
  id: string
  email: string
  name: string | null
  avatar_url: string | null
}
```

- [ ] **Step 4: Implement request helper**

Create `backend/src/auth/request.ts`:

```ts
import type { FastifyReply, FastifyRequest } from 'fastify'
import { getSessionCookie } from './cookies.js'
import { getSessionUser } from './session.js'
import type { UserRow } from '../types/db.types.js'

export async function getCurrentUser(req: FastifyRequest): Promise<UserRow | null> {
  const token = getSessionCookie(req.headers.cookie)
  return getSessionUser(token)
}

export async function requireUser(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<UserRow | null> {
  const user = await getCurrentUser(req)
  if (!user) {
    void reply.status(401).send({ error: 'Authentication required' })
    return null
  }
  return user
}
```

- [ ] **Step 5: Implement Google OAuth helper**

Create `backend/src/auth/google.ts`:

```ts
import { OAuth2Client } from 'google-auth-library'
import { env } from '../config/env.js'

export interface GoogleIdentity {
  sub: string
  email: string
  name: string | null
  picture: string | null
}

function getGoogleClient(): OAuth2Client {
  if (
    !env.GOOGLE_OAUTH_CLIENT_ID ||
    !env.GOOGLE_OAUTH_CLIENT_SECRET ||
    !env.GOOGLE_OAUTH_REDIRECT_URI
  ) {
    throw new Error('Google OAuth is not configured')
  }

  return new OAuth2Client(
    env.GOOGLE_OAUTH_CLIENT_ID,
    env.GOOGLE_OAUTH_CLIENT_SECRET,
    env.GOOGLE_OAUTH_REDIRECT_URI,
  )
}

export function buildGoogleAuthUrl(state: string): string {
  const client = getGoogleClient()
  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'select_account',
    scope: ['openid', 'email', 'profile'],
    state,
  })
}

export async function exchangeGoogleCode(code: string): Promise<GoogleIdentity> {
  const client = getGoogleClient()
  const { tokens } = await client.getToken(code)
  if (!tokens.id_token) {
    throw new Error('Google did not return an ID token')
  }

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: env.GOOGLE_OAUTH_CLIENT_ID,
  })
  const payload = ticket.getPayload()
  if (!payload?.sub || !payload.email) {
    throw new Error('Google identity is missing required fields')
  }

  return {
    sub: payload.sub,
    email: payload.email,
    name: payload.name ?? null,
    picture: payload.picture ?? null,
  }
}
```

- [ ] **Step 6: Implement auth routes**

Create `backend/src/routes/auth.ts`:

```ts
import { randomBytes } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import {
  clearCookie,
  getSessionCookie,
  OAUTH_STATE_COOKIE,
  parseCookieHeader,
  serializeCookie,
} from '../auth/cookies.js'
import { buildGoogleAuthUrl, exchangeGoogleCode } from '../auth/google.js'
import { getCurrentUser } from '../auth/request.js'
import { createSession, deleteSession } from '../auth/session.js'
import { env } from '../config/env.js'
import { db } from '../db/index.js'
import type { AuthUserResponse } from '../types/api.types.js'
import type { UserRow } from '../types/db.types.js'

function toAuthUser(user: UserRow): AuthUserResponse {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatar_url: user.avatar_url,
  }
}

export function authRoutes(app: FastifyInstance): void {
  app.get('/auth/google/start', async (_req, reply) => {
    try {
      const state = randomBytes(24).toString('base64url')
      const url = buildGoogleAuthUrl(state)
      return reply
        .header('Set-Cookie', serializeCookie(OAUTH_STATE_COOKIE, state, { maxAge: 300 }))
        .redirect(url)
    } catch (error) {
      return reply
        .status(500)
        .send({ error: error instanceof Error ? error.message : String(error) })
    }
  })

  app.get<{ Querystring: { code?: string; state?: string } }>(
    '/auth/google/callback',
    async (req, reply) => {
      const cookies = parseCookieHeader(req.headers.cookie)
      if (!req.query.code || !req.query.state || cookies[OAUTH_STATE_COOKIE] !== req.query.state) {
        return reply.status(400).send({ error: 'Invalid OAuth callback' })
      }

      const identity = await exchangeGoogleCode(req.query.code)
      const user = await db.queryOne<UserRow>(
        `INSERT INTO users (google_sub, email, name, avatar_url)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (google_sub)
       DO UPDATE SET email = EXCLUDED.email,
                     name = EXCLUDED.name,
                     avatar_url = EXCLUDED.avatar_url,
                     updated_at = NOW()
       RETURNING *`,
        [identity.sub, identity.email, identity.name, identity.picture],
      )
      if (!user) return reply.status(500).send({ error: 'Failed to create user' })

      const session = await createSession(user.id)
      return reply
        .headers({
          'Set-Cookie': [
            serializeCookie(env.SESSION_COOKIE_NAME, session.token, { expires: session.expiresAt }),
            clearCookie(OAUTH_STATE_COOKIE),
          ],
        })
        .redirect(env.FRONTEND_URL)
    },
  )

  app.get('/auth/me', async (req, reply) => {
    const user = await getCurrentUser(req)
    if (!user) return reply.status(401).send({ error: 'Authentication required' })
    return toAuthUser(user)
  })

  app.post('/auth/logout', async (req, reply) => {
    await deleteSession(getSessionCookie(req.headers.cookie))
    return reply.header('Set-Cookie', clearCookie(env.SESSION_COOKIE_NAME)).status(204).send()
  })
}
```

- [ ] **Step 7: Register auth routes and credentialed CORS**

Modify `backend/src/app.ts`:

```ts
import { authRoutes } from './routes/auth.js'
```

Change CORS registration:

```ts
await app.register(cors, {
  origin: true,
  credentials: true,
})
```

Register routes before data routes:

```ts
await app.register(authRoutes)
```

- [ ] **Step 8: Run auth tests**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/integration/auth.test.ts
```

Expected: PASS.

---

### Task 5: Protect Prompt And Version Routes

**Files:**

- Modify: `backend/src/routes/prompts.ts`
- Modify: `backend/src/routes/versions.ts`
- Modify: `backend/tests/integration/prompts.test.ts`
- Test: `backend/tests/integration/prompt-ownership.test.ts`

- [ ] **Step 1: Write failing ownership tests**

Create `backend/tests/integration/prompt-ownership.test.ts`:

```ts
import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { createTestUser, injectAs } from '../helpers/auth.js'

describe('prompt ownership', () => {
  test('requires authentication for prompt routes', async () => {
    const app = await buildApp()

    const response = await app.inject({ method: 'GET', url: '/prompts' })

    await app.close()

    expect(response.statusCode).toBe(401)
  })

  test('lists only prompts owned by the current user', async () => {
    const app = await buildApp()
    const alice = await createTestUser('alice@example.com')
    const bob = await createTestUser('bob@example.com')

    await injectAs(app, alice, {
      method: 'POST',
      url: '/prompts',
      payload: { name: 'Alice prompt', description: null },
    })
    await injectAs(app, bob, {
      method: 'POST',
      url: '/prompts',
      payload: { name: 'Bob prompt', description: null },
    })

    const response = await injectAs(app, alice, { method: 'GET', url: '/prompts' })

    await app.close()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toHaveLength(1)
    expect(response.json()[0].name).toBe('Alice prompt')
  })

  test('returns 404 when reading another user prompt', async () => {
    const app = await buildApp()
    const alice = await createTestUser('alice-read@example.com')
    const bob = await createTestUser('bob-read@example.com')

    const created = await injectAs(app, bob, {
      method: 'POST',
      url: '/prompts',
      payload: { name: 'Bob private prompt', description: null },
    })

    const response = await injectAs(app, alice, {
      method: 'GET',
      url: `/prompts/${created.json().id}`,
    })

    await app.close()

    expect(response.statusCode).toBe(404)
  })
})
```

- [ ] **Step 2: Run ownership tests to verify failure**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/integration/prompt-ownership.test.ts
```

Expected: FAIL because prompt routes are not protected or scoped.

- [ ] **Step 3: Protect prompt routes**

Modify each handler in `backend/src/routes/prompts.ts`:

```ts
import { requireUser } from '../auth/request.js'
```

Use `const user = await requireUser(req, reply); if (!user) return` at the top of each handler.

Change create insert:

```sql
INSERT INTO prompts (user_id, name, description) VALUES ($1, $2, $3) RETURNING *
```

with params:

```ts
;[user.id, body.data.name, body.data.description ?? null]
```

Change list query to:

```sql
WHERE p.user_id = $1
ORDER BY p.created_at DESC
```

Change single prompt lookup to:

```sql
SELECT * FROM prompts WHERE id = $1 AND user_id = $2
```

Change patch lookup and update to include `user_id = $2`, shifting update params so only the owner can update.

- [ ] **Step 4: Protect version routes through prompt ownership**

Modify `backend/src/routes/versions.ts`:

```ts
import { requireUser } from '../auth/request.js'
```

At the top of each handler, require the user.

Parent prompt lookup must be:

```sql
SELECT * FROM prompts WHERE id = $1 AND user_id = $2
```

with `[params.data.id, user.id]`.

Version list and compare handlers must first verify the prompt belongs to the user. Return `404` when the prompt is missing for that user.

- [ ] **Step 5: Update existing prompt tests to authenticate**

In `backend/tests/integration/prompts.test.ts`, create one user per test and replace `app.inject(...)` calls for protected routes with `injectAs(app, user, ...)`. Keep the validation test authenticated so it still exercises request body validation instead of auth.

- [ ] **Step 6: Run prompt tests**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/integration/prompts.test.ts tests/integration/prompt-ownership.test.ts
```

Expected: PASS.

---

### Task 6: Protect Test Set And Case Routes

**Files:**

- Modify: `backend/src/routes/test-sets.ts`
- Test: `backend/tests/integration/test-set-ownership.test.ts`

- [ ] **Step 1: Write failing test set ownership tests**

Create `backend/tests/integration/test-set-ownership.test.ts`:

```ts
import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { createTestUser, injectAs } from '../helpers/auth.js'

describe('test set ownership', () => {
  test('lists only test sets owned by the current user', async () => {
    const app = await buildApp()
    const alice = await createTestUser('sets-alice@example.com')
    const bob = await createTestUser('sets-bob@example.com')

    await injectAs(app, alice, {
      method: 'POST',
      url: '/test-sets',
      payload: { name: 'Alice set', description: null },
    })
    await injectAs(app, bob, {
      method: 'POST',
      url: '/test-sets',
      payload: { name: 'Bob set', description: null },
    })

    const response = await injectAs(app, alice, { method: 'GET', url: '/test-sets' })

    await app.close()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toHaveLength(1)
    expect(response.json()[0].name).toBe('Alice set')
  })

  test('returns 404 when adding cases to another user test set', async () => {
    const app = await buildApp()
    const alice = await createTestUser('case-alice@example.com')
    const bob = await createTestUser('case-bob@example.com')

    const bobSet = await injectAs(app, bob, {
      method: 'POST',
      url: '/test-sets',
      payload: { name: 'Bob set', description: null },
    })

    const response = await injectAs(app, alice, {
      method: 'POST',
      url: `/test-sets/${bobSet.json().id}/cases`,
      payload: { input: 'hello', expected_output: 'world' },
    })

    await app.close()

    expect(response.statusCode).toBe(404)
  })
})
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/integration/test-set-ownership.test.ts
```

Expected: FAIL because test-set routes are not protected or scoped.

- [ ] **Step 3: Protect test set routes**

Modify `backend/src/routes/test-sets.ts`:

```ts
import { requireUser } from '../auth/request.js'
```

Require user in each route.

Create test sets with:

```sql
INSERT INTO test_sets (user_id, name, description) VALUES ($1, $2, $3) RETURNING *
```

List with:

```sql
SELECT * FROM test_sets WHERE user_id = $1 ORDER BY created_at DESC
```

For case create/list/delete, first verify:

```sql
SELECT * FROM test_sets WHERE id = $1 AND user_id = $2
```

Return `404` if the parent test set is not owned by the current user. Case delete can keep `DELETE FROM test_cases WHERE id = $1 AND test_set_id = $2 RETURNING *` after the parent ownership check.

- [ ] **Step 4: Run test set tests**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/integration/test-set-ownership.test.ts
```

Expected: PASS.

---

### Task 7: Protect Eval And Improve Routes

**Files:**

- Modify: `backend/src/routes/evals.ts`
- Modify: `backend/src/routes/improve-prompt.ts`
- Modify: `backend/tests/integration/evals.test.ts`
- Modify: `backend/tests/integration/improve-prompt.test.ts`
- Test: `backend/tests/integration/eval-ownership.test.ts`
- Test: `backend/tests/integration/improve-ownership.test.ts`

- [ ] **Step 1: Write failing eval ownership test**

Create `backend/tests/integration/eval-ownership.test.ts`:

```ts
import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { createTestUser, injectAs } from '../helpers/auth.js'

describe('eval ownership', () => {
  test('rejects eval creation when prompt version and test set belong to different users', async () => {
    const app = await buildApp()
    const alice = await createTestUser('eval-alice@example.com')
    const bob = await createTestUser('eval-bob@example.com')

    const alicePrompt = await injectAs(app, alice, {
      method: 'POST',
      url: '/prompts',
      payload: { name: 'Alice prompt', description: null },
    })
    const aliceVersion = await injectAs(app, alice, {
      method: 'POST',
      url: `/prompts/${alicePrompt.json().id}/versions`,
      payload: {
        system_prompt: 'Classify.',
        user_prompt_template: 'Input: {{input}}',
        provider: 'openai',
        model: 'gpt-4o-mini',
      },
    })
    const bobSet = await injectAs(app, bob, {
      method: 'POST',
      url: '/test-sets',
      payload: { name: 'Bob set', description: null },
    })

    const response = await injectAs(app, alice, {
      method: 'POST',
      url: '/evals',
      payload: {
        prompt_version_id: aliceVersion.json().id,
        test_set_id: bobSet.json().id,
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
      },
    })

    await app.close()

    expect(response.statusCode).toBe(404)
  })
})
```

- [ ] **Step 2: Write failing improve ownership test**

Create `backend/tests/integration/improve-ownership.test.ts`:

```ts
import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app.js'
import { createTestUser, injectAs } from '../helpers/auth.js'

describe('improve prompt ownership', () => {
  test('rejects another user test set', async () => {
    const app = await buildApp()
    const alice = await createTestUser('improve-alice@example.com')
    const bob = await createTestUser('improve-bob@example.com')

    const bobSet = await injectAs(app, bob, {
      method: 'POST',
      url: '/test-sets',
      payload: { name: 'Bob set', description: null },
    })

    const response = await injectAs(app, alice, {
      method: 'POST',
      url: '/improve-prompt',
      payload: {
        system_prompt: 'Classify.',
        user_prompt_template: 'Input: {{input}}',
        test_set_id: bobSet.json().id,
        generator_provider: 'openai',
        generator_model: 'gpt-4o-mini',
        judge_provider: 'openai',
        judge_model: 'gpt-4o-mini',
        max_iterations: 1,
      },
    })

    await app.close()

    expect(response.statusCode).toBe(404)
  })
})
```

- [ ] **Step 3: Run tests to verify failure**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/integration/eval-ownership.test.ts tests/integration/improve-ownership.test.ts
```

Expected: FAIL because eval and improve routes are not ownership-aware.

- [ ] **Step 4: Protect eval routes**

Modify `backend/src/routes/evals.ts`:

```ts
import { requireUser } from '../auth/request.js'
```

Require user in each route.

For eval creation, replace separate global lookups with owner-aware checks:

```sql
SELECT pv.*
  FROM prompt_versions pv
  JOIN prompts p ON p.id = pv.prompt_id
 WHERE pv.id = $1
   AND p.user_id = $2
```

```sql
SELECT * FROM test_sets WHERE id = $1 AND user_id = $2
```

Insert eval runs with `user_id`:

```sql
INSERT INTO eval_runs (user_id, prompt_version_id, test_set_id, judge_provider, judge_model)
VALUES ($1, $2, $3, $4, $5)
RETURNING *
```

For status/results reads, require:

```sql
WHERE ev.id = $1 AND ev.user_id = $2
```

Return `404` for missing or cross-user evals.

- [ ] **Step 5: Protect improve routes**

Change `buildImproverInput` in `backend/src/routes/improve-prompt.ts` to accept `userId: string` and check:

```sql
SELECT * FROM test_sets WHERE id = $1 AND user_id = $2
```

Require user in both `/improve-prompt` and `/improve-prompt/stream`. Keep the stream `OPTIONS` route public and set its `Access-Control-Allow-Headers` response to `Content-Type, Accept`. The stream `POST` must be authenticated before calling `buildImproverInput`.

- [ ] **Step 6: Update existing eval/improve tests**

Modify `backend/tests/integration/evals.test.ts` and `backend/tests/integration/improve-prompt.test.ts` so fixtures create a user and pass authenticated cookies through `injectAs`.

- [ ] **Step 7: Run eval/improve tests**

Run:

```bash
./node_modules/.bin/pnpm --filter backend exec vitest run tests/integration/evals.test.ts tests/integration/eval-ownership.test.ts tests/integration/improve-prompt.test.ts tests/integration/improve-ownership.test.ts
```

Expected: PASS.

---

### Task 8: Wire Frontend Auth State And Cookie Requests

**Files:**

- Modify: `frontend/src/types/api.types.ts`
- Modify: `frontend/src/api/client.ts`
- Modify: `frontend/src/api/index.ts`
- Create: `frontend/src/components/AuthGate.tsx`
- Modify: `frontend/src/components/Sidebar.tsx`
- Modify: `frontend/src/routes/__root.tsx`

- [ ] **Step 1: Add frontend auth type**

Add to `frontend/src/types/api.types.ts`:

```ts
export interface AuthUser {
  id: string
  email: string
  name: string | null
  avatar_url: string | null
}
```

- [ ] **Step 2: Send credentials from API client**

Modify `frontend/src/api/client.ts` fetch call:

```ts
const res = await fetch(`${BASE_URL}${path}`, {
  ...init,
  credentials: 'include',
  headers,
  body,
})
```

- [ ] **Step 3: Add auth API methods**

In `frontend/src/api/index.ts`, import `AuthUser` and add:

```ts
  // Auth
  me: () => apiFetch<AuthUser>("/auth/me"),
  logout: () => apiFetch<void>("/auth/logout", { method: "POST" }),
  googleLoginUrl: () => `${BASE_URL}/auth/google/start`,
```

Also add `credentials: "include"` to the `fetch` call in `improvePromptStream`.

- [ ] **Step 4: Create AuthGate**

Create `frontend/src/components/AuthGate.tsx`:

```tsx
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { LogIn } from 'lucide-react'
import type { ReactNode } from 'react'
import { api } from '@/api'
import { Sidebar } from '@/components/Sidebar'

export function AuthGate({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const me = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: api.me,
    retry: false,
  })

  if (me.isLoading) {
    return <div className="min-h-screen bg-base-950" />
  }

  if (me.isError || !me.data) {
    return (
      <div className="min-h-screen bg-base-950 text-zinc-300 flex items-center justify-center px-4">
        <div className="w-full max-w-sm border border-base-800 bg-base-900 p-6 rounded-lg">
          <div className="flex items-center gap-2.5">
            <div className="size-6 rounded bg-brand shadow-[0_0_18px_rgba(34,211,238,0.45)]" />
            <span className="font-semibold text-white tracking-tight text-base">PromptLens</span>
          </div>
          <h1 className="mt-6 text-xl font-semibold text-white">Sign in</h1>
          <p className="mt-2 text-sm text-zinc-500">
            Use your Google account to access your prompt workspace.
          </p>
          <button
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-bold text-base-950 hover:brightness-110"
            onClick={() => {
              window.location.href = api.googleLoginUrl()
            }}
          >
            <LogIn className="size-4" />
            Continue with Google
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-base-950 text-zinc-300">
      <Sidebar
        user={me.data}
        onLogout={async () => {
          await api.logout()
          queryClient.clear()
        }}
      />
      <main className="pl-60 min-h-screen">{children}</main>
    </div>
  )
}
```

- [ ] **Step 5: Update Sidebar props**

Modify `frontend/src/components/Sidebar.tsx`:

```tsx
import type { AuthUser } from "@/types/api.types";
import { LogOut } from "lucide-react";

export function Sidebar({ user, onLogout }: { user: AuthUser; onLogout: () => void | Promise<void> }) {
```

Replace the footer with:

```tsx
<div className="p-4 border-t border-base-800">
  <div className="flex items-center gap-3">
    <div className="size-8 rounded-full bg-base-700 flex items-center justify-center text-[10px] font-bold text-white overflow-hidden">
      {user.avatar_url ? (
        <img src={user.avatar_url} alt="" className="size-full object-cover" />
      ) : (
        (user.name ?? user.email).slice(0, 2).toUpperCase()
      )}
    </div>
    <div className="min-w-0 flex-1 text-xs">
      <p className="truncate text-white font-medium leading-tight">{user.name ?? user.email}</p>
      <p className="truncate text-zinc-500 font-mono leading-tight">{user.email}</p>
    </div>
    <button
      className="size-8 rounded-md border border-base-700 text-zinc-400 hover:bg-base-800 hover:text-white flex items-center justify-center"
      onClick={() => void onLogout()}
      title="Sign out"
    >
      <LogOut className="size-4" />
    </button>
  </div>
</div>
```

- [ ] **Step 6: Wrap root workspace**

Modify `frontend/src/routes/__root.tsx`:

```tsx
import { AuthGate } from '../components/AuthGate'
```

Change `RootComponent` return to:

```tsx
return (
  <QueryClientProvider client={queryClient}>
    <AuthGate>
      <Outlet />
    </AuthGate>
  </QueryClientProvider>
)
```

Remove direct `Sidebar` import and the old shell markup.

- [ ] **Step 7: Run frontend typecheck**

Run:

```bash
./node_modules/.bin/pnpm --filter frontend typecheck
```

Expected: PASS.

---

### Task 9: Full Verification And Runtime Check

**Files:**

- No new files unless verification exposes defects.

- [ ] **Step 1: Run backend typecheck**

Run:

```bash
./node_modules/.bin/pnpm --filter backend typecheck
```

Expected: PASS.

- [ ] **Step 2: Run backend tests**

Run:

```bash
./node_modules/.bin/pnpm --filter backend test
```

Expected: PASS.

- [ ] **Step 3: Run frontend typecheck**

Run:

```bash
./node_modules/.bin/pnpm --filter frontend typecheck
```

Expected: PASS.

- [ ] **Step 4: Run frontend build**

Run:

```bash
./node_modules/.bin/pnpm --filter frontend build
```

Expected: PASS.

- [ ] **Step 5: Restart dev stack**

Stop any existing dev process, then run:

```bash
./node_modules/.bin/pnpm dev
```

Expected:

- Backend listens on `http://localhost:3001`.
- Eval worker process starts.
- Frontend starts on the first available Vite port.
- Unauthenticated browser view shows the Google sign-in screen.

- [ ] **Step 6: Manual Google OAuth check**

Set these real values in `backend/.env`:

```dotenv
GOOGLE_OAUTH_CLIENT_ID=<google-client-id>
GOOGLE_OAUTH_CLIENT_SECRET=<google-client-secret>
GOOGLE_OAUTH_REDIRECT_URI=http://localhost:3001/auth/google/callback
SESSION_SECRET=<at-least-32-random-characters>
FRONTEND_URL=http://localhost:8081
```

In Google Cloud Console, configure the OAuth client redirect URI as:

```text
http://localhost:3001/auth/google/callback
```

Visit the frontend, click "Continue with Google", complete login, and confirm:

- The app redirects back to the frontend.
- Sidebar shows the signed-in Google account.
- Creating a prompt as one Google user does not show for another Google user.

---

## Self-Review Checklist

- Spec coverage: Google OAuth, all Google accounts, sessions, HTTP-only cookies, user-owned prompts/test sets/evals, frontend auth gate, and route protection are covered.
- Placeholder scan: no task uses TBD/TODO/fill-in language.
- Type consistency: backend uses `UserRow`, `SessionRow`, `AuthUserResponse`; frontend uses `AuthUser`.
- Risk note: Google OAuth cannot be fully verified by automated tests without external credentials, so the plan includes mocked/unit coverage for primitives and a manual OAuth check.
