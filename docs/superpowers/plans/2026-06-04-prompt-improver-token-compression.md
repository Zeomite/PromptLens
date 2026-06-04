# Prompt Improver Token Compression Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add correctness-preserving token compression to Prompt Improver after a passing prompt is found.

**Architecture:** Keep `backend/src/services/prompt-improver.ts` as the core orchestration unit. Add deterministic prompt-size helpers, a compression rubric/prompt builder, and response metadata. Update frontend types and Improve page rendering to show token optimization details.

**Tech Stack:** TypeScript, Vitest, Fastify route response types, React/TanStack frontend types.

---

### Task 1: Backend Unit Tests

**Files:**
- Modify: `backend/tests/unit/improver.test.ts`

- [x] **Step 1: Add a test that compresses after a passing prompt**

Add a test where the first evaluation passes, the compression generator returns a shorter prompt, and the compressed prompt passes on rerun. Assert the final prompt is compressed, `compression_attempt` exists, and token metadata shows saved tokens.

- [x] **Step 2: Add a test that rejects failed compression**

Add a test where the original/passing prompt passes, compressed prompt fails, and the result returns the last passing prompt with `accepted: false`.

- [x] **Step 3: Run focused tests**

Run: `pnpm --filter backend vitest run tests/unit/improver.test.ts`

Expected: tests fail before implementation because `token_optimization` and `compression_attempt` do not exist.

### Task 2: Backend Implementation

**Files:**
- Modify: `backend/src/services/prompt-improver.ts`

- [x] **Step 1: Add prompt-size helpers**

Add helpers to count approximate tokens from `system_prompt` plus `user_prompt_template`, and compute token savings.

- [x] **Step 2: Add compression rubric and parser usage**

Add a compression-specific system prompt that tells the model to shorten the passing prompt while preserving behavior and using original prompt as intent context.

- [x] **Step 3: Add compression orchestration**

After an iteration passes, call the compression model, run one validation iteration with the compressed prompt, and accept it only if validation passes.

- [x] **Step 4: Return metadata**

Return `token_optimization` and `compression_attempt` from `improvePrompt()`.

- [x] **Step 5: Run focused tests**

Run: `pnpm --filter backend vitest run tests/unit/improver.test.ts`

Expected: all improver unit tests pass.

### Task 3: Frontend Types and UI

**Files:**
- Modify: `frontend/src/types/api.types.ts`
- Modify: `frontend/src/routes/improve.tsx`

- [x] **Step 1: Add response types**

Add `PromptSizeSummary`, `TokenOptimizationSummary`, and `compression_attempt` fields matching the backend response.

- [x] **Step 2: Render token optimization summary**

On Improve results, show original tokens, final tokens, tokens saved, percent saved, and whether compression was accepted.

- [x] **Step 3: Run frontend checks**

Run: `pnpm --filter frontend typecheck && pnpm --filter frontend build`

Expected: both commands pass.

### Task 4: Full Verification

**Files:**
- No file edits.

- [x] **Step 1: Run root typecheck**

Run: `npm run typecheck`

Expected: exit 0.

- [x] **Step 2: Run root build**

Run: `npm run build`

Expected: exit 0.

- [x] **Step 3: Run root lint**

Run: `npm run lint`

Expected: exit 0. Existing frontend warnings are acceptable because the lint script does not fail on warnings.

- [x] **Step 4: Run backend tests**

Run: `npm run test`

Expected: 36+ tests pass. If local Postgres is blocked by sandbox, rerun with local-network approval.

