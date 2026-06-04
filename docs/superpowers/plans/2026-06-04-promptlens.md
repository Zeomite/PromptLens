# PromptLens Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the PromptLens TypeScript monorepo MVP with backend, frontend, migrations, provider registry, eval queue, tests, and tooling.

**Architecture:** Use a pnpm workspace with backend and frontend packages. The backend owns typed environment parsing, database access, LLM providers, Fastify routes, BullMQ queue/worker code, and tests. The frontend owns typed API wrappers and React pages/components for the MVP workflows.

**Tech Stack:** TypeScript 5, Node.js, Fastify, PostgreSQL `pg`, Redis `ioredis`, BullMQ, OpenAI SDK, Anthropic SDK, Zod, Vitest, React 18, Vite, TailwindCSS, ESLint, Prettier, Husky, lint-staged.

---

### Task 1: Workspace and Tooling

**Files:**

- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `tsconfig.base.json`
- Create: `.eslintrc.json`
- Create: `.prettierrc`
- Create: `.gitignore`
- Create: `.husky/pre-commit`
- Create: `backend/package.json`
- Create: `frontend/package.json`

- [ ] **Step 1: Add root workspace configuration**

Create the root package, workspace file, shared TypeScript config, lint config, formatter config, ignore file, and pre-commit hook matching the approved prompt.

- [ ] **Step 2: Add package manifests**

Create backend and frontend manifests with ESM modules, development scripts, build scripts, and dependencies for the requested stack.

### Task 2: Backend Types, Config, DB, and Migrations

**Files:**

- Create: `backend/tsconfig.json`
- Create: `backend/vitest.config.ts`
- Create: `backend/src/config/env.ts`
- Create: `backend/src/types/db.types.ts`
- Create: `backend/src/types/llm.types.ts`
- Create: `backend/src/types/api.types.ts`
- Create: `backend/src/db/index.ts`
- Create: `backend/src/db/migrate.ts`
- Create: `backend/src/db/migrations/001_init.sql`
- Create: `backend/src/db/migrations/002_add_provider_column.sql`

- [ ] **Step 1: Add backend TS and Vitest config**

Configure NodeNext TypeScript and Vitest coverage for backend source and tests.

- [ ] **Step 2: Add Zod environment parsing**

Implement `env` so all required backend variables are parsed once and `NODE_ENV=test` can use `DATABASE_URL_TEST` as `DATABASE_URL`.

- [ ] **Step 3: Add typed DB wrapper**

Implement `db.query<T>()`, `db.queryOne<T>()`, and `db.end()` using `pg.Pool`.

- [ ] **Step 4: Add migrations**

Create the schema from the prompt and a compatibility no-op migration for the provider column already present in `001_init.sql`.

### Task 3: Backend LLM and Services

**Files:**

- Create: `backend/src/llm/base.provider.ts`
- Create: `backend/src/llm/providers/openai.provider.ts`
- Create: `backend/src/llm/providers/anthropic.provider.ts`
- Create: `backend/src/llm/registry.ts`
- Create: `backend/src/services/judge.ts`
- Create: `backend/src/services/evaluator.ts`

- [ ] **Step 1: Add provider abstraction and implementations**

Implement the abstract provider, OpenAI provider, Anthropic provider, and registry singleton.

- [ ] **Step 2: Add judge parsing service**

Implement `JUDGE_RUBRIC`, `buildJudgePrompt()`, and `parseJudgment()`.

- [ ] **Step 3: Add evaluator helpers**

Implement score aggregation helpers used by eval routes.

### Task 4: Backend Routes, Queue, Worker, and App

**Files:**

- Create: `backend/src/queues/eval.queue.ts`
- Create: `backend/src/workers/eval.worker.ts`
- Create: `backend/src/routes/prompts.ts`
- Create: `backend/src/routes/versions.ts`
- Create: `backend/src/routes/test-sets.ts`
- Create: `backend/src/routes/evals.ts`
- Create: `backend/src/routes/providers.ts`
- Create: `backend/src/app.ts`
- Create: `backend/src/server.ts`

- [ ] **Step 1: Add queue and worker**

Create the BullMQ queue and worker processing flow, including failed-run status updates.

- [ ] **Step 2: Add Fastify routes**

Implement all routes in the API summary with Zod validation and typed route generics.

- [ ] **Step 3: Add app and server entrypoints**

Register CORS, helmet, sensible, health, and all route modules.

### Task 5: Backend Tests

**Files:**

- Create: `backend/tests/setup.ts`
- Create: `backend/tests/unit/judge.test.ts`
- Create: `backend/tests/unit/registry.test.ts`
- Create: `backend/tests/integration/prompts.test.ts`
- Create: `backend/tests/integration/evals.test.ts`

- [ ] **Step 1: Write unit tests for judge and registry**

Cover valid judgment JSON, failures, fenced JSON, provider registration, duplicate providers, unsupported providers, unsupported models, and list shape.

- [ ] **Step 2: Write integration tests**

Cover prompt creation/list/get and eval creation/status using database fixtures.

### Task 6: Frontend App

**Files:**

- Create: `frontend/tsconfig.json`
- Create: `frontend/vite.config.ts`
- Create: `frontend/index.html`
- Create: `frontend/tailwind.config.ts`
- Create: `frontend/postcss.config.cjs`
- Create: `frontend/src/types/api.types.ts`
- Create: `frontend/src/api/client.ts`
- Create: `frontend/src/api/prompts.api.ts`
- Create: `frontend/src/api/evals.api.ts`
- Create: `frontend/src/api/providers.api.ts`
- Create: `frontend/src/hooks/useProviders.ts`
- Create: `frontend/src/components/ProviderModelSelect.tsx`
- Create: `frontend/src/components/ScoreCard.tsx`
- Create: `frontend/src/components/ResultsTable.tsx`
- Create: `frontend/src/components/VersionDiff.tsx`
- Create: `frontend/src/pages/PromptsPage.tsx`
- Create: `frontend/src/pages/PromptDetailPage.tsx`
- Create: `frontend/src/pages/TestSetsPage.tsx`
- Create: `frontend/src/pages/EvalPage.tsx`
- Create: `frontend/src/App.tsx`
- Create: `frontend/src/main.tsx`
- Create: `frontend/src/styles/index.css`

- [ ] **Step 1: Add frontend configuration**

Configure Vite, React, Tailwind, and TypeScript.

- [ ] **Step 2: Add typed API client and wrappers**

Implement generic `get<T>()` and `post<T>()`, typed `ApiError`, and wrappers for prompts, evals, and providers.

- [ ] **Step 3: Add hooks, components, pages, and styling**

Create the MVP UI using typed data, provider selection, score display, eval result tables, version diffs, and page-level workflows.

### Task 7: Verification

**Files:**

- Modify as needed based on verification output.

- [ ] **Step 1: Run dependency-aware checks**

Run `pnpm --version`, `pnpm install`, `pnpm lint`, `pnpm typecheck`, and `pnpm test` if pnpm and dependencies are available.

- [ ] **Step 2: Report exact limitations**

If verification cannot run because pnpm, PostgreSQL, Redis, or network dependency installation is unavailable, report that explicitly with command output.
