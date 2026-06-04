# PromptLens Design

## Goal

PromptLens is a prompt evaluation and versioning toolkit. Users create prompts, add prompt versions, maintain test sets, run queued evaluations, judge outputs with a selected LLM provider, and inspect scores and regressions across versions.

## Architecture

The project is a pnpm workspace with two applications: `backend` and `frontend`. The backend is a Node.js 20+ TypeScript service using Fastify, PostgreSQL through typed raw `pg` queries, Redis-backed BullMQ jobs, and provider adapters for OpenAI and Anthropic. The frontend is a Vite React TypeScript app using a typed fetch client and TailwindCSS.

## Backend Scope

The backend exposes CRUD-style routes for prompts, prompt versions, test sets, eval runs, eval results, provider metadata, and health checks. All API boundaries validate inputs with Zod before use. Database access goes through `db.query<T>()` and `db.queryOne<T>()`, with row types defined in `src/types/db.types.ts`.

Prompt versions store provider, model, prompt templates, and a `diff_from_previous` field computed from the previous version using the `diff` package. Eval runs are inserted as `pending`, enqueued via BullMQ, processed by a worker, and updated to `completed` or `failed`.

## LLM Provider Design

Provider implementations extend a common `BaseProvider` with `name`, `supportedModels`, and `complete()`. A singleton `llmRegistry` registers OpenAI and Anthropic. Adding a provider requires only a provider file, a registry import/register call, and environment schema additions.

## Frontend Scope

The frontend provides pages for prompts, prompt details, test sets, and eval runs. It uses typed API wrappers and presentational components for provider/model selection, score cards, result tables, and version diffs.

## Error Handling

Environment variables are parsed once at startup in `backend/src/config/env.ts`; missing required configuration terminates startup. Routes return `400` for validation errors, `404` for missing resources, and use Fastify sensible errors for common failures. Worker failures mark eval runs as `failed`.

## Testing

Vitest covers judge parsing, registry behavior, prompt routes, and eval routes. Unit tests avoid real LLM calls. Integration tests assume PostgreSQL is available through `DATABASE_URL_TEST` and truncate tables between tests.
