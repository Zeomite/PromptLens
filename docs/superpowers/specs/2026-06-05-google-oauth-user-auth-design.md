# Google OAuth User Auth Design

## Goal

Add Google OAuth authentication to PromptLens and make workspace data user-scoped. Any Google account can sign in. Prompts, prompt versions, test sets, test cases, eval runs, and eval results must only be visible or usable by the authenticated user who owns the related top-level resource.

## Current State

The backend has no authentication boundary. Routes read and write shared tables directly:

- `prompts` and `prompt_versions` are global.
- `test_sets` and `test_cases` are global.
- `eval_runs` reference prompt versions and test sets without checking ownership.
- `eval_results` inherit visibility from their eval run, but there is no owner.
- The frontend sends no credentials and assumes every API route is public.

The existing BullMQ worker processes eval jobs by eval run id. It can continue doing that if `eval_runs` carries the owner and the route validates ownership before enqueueing.

## Recommended Approach

Use Google OAuth with backend-owned sessions and HTTP-only cookies.

The backend handles the OAuth redirect flow, exchanges Google authorization codes, verifies the returned identity, creates or updates a local user record, creates an opaque session, stores only a hash of the session token, and sends the raw token to the browser in an HTTP-only cookie.

The frontend never stores Google tokens or session tokens in JavaScript-accessible storage. It calls `/auth/me` with credentials to determine whether a user is signed in. Protected API requests include cookies via `credentials: "include"`.

## Data Model

Add a `users` table:

- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `google_sub TEXT NOT NULL UNIQUE`
- `email TEXT NOT NULL`
- `name TEXT`
- `avatar_url TEXT`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`

Add a `sessions` table:

- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`
- `token_hash TEXT NOT NULL UNIQUE`
- `expires_at TIMESTAMPTZ NOT NULL`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`

Add ownership columns:

- `prompts.user_id UUID REFERENCES users(id) ON DELETE CASCADE`
- `test_sets.user_id UUID REFERENCES users(id) ON DELETE CASCADE`
- `eval_runs.user_id UUID REFERENCES users(id) ON DELETE CASCADE`

Prompt versions inherit ownership through `prompts`. Test cases inherit ownership through `test_sets`. Eval results inherit ownership through `eval_runs`.

For existing local data, the migration will create a deterministic development owner user and assign existing rows to that user before making ownership columns non-null. This keeps current local data usable after auth lands.

## Backend Auth Flow

Add these routes:

- `GET /auth/google/start`
  - Generates a random OAuth state.
  - Stores a short-lived state cookie.
  - Redirects to Google OAuth with scopes `openid email profile`.

- `GET /auth/google/callback`
  - Validates the returned `state` against the state cookie.
  - Exchanges the authorization code with Google.
  - Verifies the ID token and reads `sub`, `email`, `name`, and `picture`.
  - Upserts the user by `google_sub`.
  - Creates a session row with a hashed random token.
  - Sets an HTTP-only session cookie.
  - Redirects to the frontend app root.

- `GET /auth/me`
  - Returns the current user when the session cookie is valid.
  - Returns `401` when unauthenticated.

- `POST /auth/logout`
  - Deletes the current session from the database when present.
  - Clears the session cookie.
  - Returns `204`.

## Backend Route Protection

All app data routes are protected:

- `GET /providers` and `GET /health` remain public.
- Auth routes remain public.
- Prompts, versions, test sets, evals, and improve routes require a valid session.

Ownership checks:

- `POST /prompts` inserts `user_id` from the session.
- `GET /prompts` returns only prompts owned by the session user.
- `GET/PATCH /prompts/:id` require `prompts.user_id = currentUser.id`.
- Version create/list/compare routes require the parent prompt to belong to the session user.
- `POST /test-sets` inserts `user_id` from the session.
- `GET /test-sets` returns only the session user's test sets.
- Test case create/list/delete routes require the parent test set to belong to the session user.
- `POST /evals` requires both the prompt version's prompt and the test set to belong to the session user, then inserts `eval_runs.user_id`.
- `GET /evals/:id` and `/evals/:id/results` require `eval_runs.user_id = currentUser.id`.
- Improve prompt routes require the referenced test set to belong to the session user.

For resources that exist but belong to another user, return `404` rather than `403` to avoid leaking ids across accounts.

## Frontend Experience

On app startup, the frontend calls `/auth/me`.

When unauthenticated:

- Render a focused sign-in screen instead of the workspace shell.
- The primary action is "Continue with Google".
- Clicking it navigates the browser to `${API_BASE_URL}/auth/google/start`.

When authenticated:

- Render the existing workspace shell.
- Show the signed-in user's name or email in the sidebar.
- Add a logout button that calls `/auth/logout`, clears React Query cache, and returns to the sign-in screen.

The API client sets `credentials: "include"` for all fetches. The improve prompt streaming request also sends credentials.

If any protected API call returns `401`, the frontend invalidates the current user state and shows the sign-in screen.

## Configuration

Backend environment variables:

- `GOOGLE_OAUTH_CLIENT_ID`
- `GOOGLE_OAUTH_CLIENT_SECRET`
- `GOOGLE_OAUTH_REDIRECT_URI`
- `SESSION_COOKIE_NAME` default `promptlens_session`
- `SESSION_SECRET`
- `FRONTEND_URL` default `http://localhost:8081`

Cookie settings:

- `httpOnly: true`
- `sameSite: "lax"`
- `secure: true` in production, `false` in development
- `path: "/"`
- Session lifetime: 7 days

The Google OAuth redirect URI must match the backend callback route, for example `http://localhost:3001/auth/google/callback` in local development.

## Security Notes

The backend stores opaque session token hashes, not raw session tokens. Session comparison is performed against the hash of the presented cookie.

Google OAuth state is required and short-lived to reduce CSRF risk during login.

Google ID token validation must verify issuer, audience, expiry, and subject. All Google accounts are allowed; no email-domain restriction is applied.

Frontend JavaScript must not read or store auth tokens.

## Testing

Backend tests cover:

- `/auth/me` returns `401` without a session.
- Authenticated test helper can create a user/session and call protected routes.
- Prompt and test set list routes only return rows owned by the current user.
- Cross-user resource access returns `404`.
- Eval creation rejects mixed ownership between prompt version and test set.
- Eval status/results are only accessible to the owning user.
- Improve prompt rejects test sets owned by another user.

Frontend tests or type checks cover:

- API client sends credentials.
- Authenticated user state drives workspace shell rendering.
- Unauthenticated state renders the Google sign-in screen.

Full verification includes backend typecheck, backend tests, frontend typecheck, and frontend build.
