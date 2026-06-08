# Render Single-Instance Deployment

PromptLens can run on one Render web service for MVP deployments. The single web service starts:

- the public frontend SSR server
- the backend API under `/api`
- the BullMQ eval worker

Render Postgres and Render Key Value are still required for persistence and the eval queue.

## Render Blueprint

Use `render.yaml` from the repository root. It creates:

- `promptlens`: one Node web service
- `promptlens-db`: Render Postgres
- `promptlens-redis`: Render Key Value

The web service uses:

```bash
pnpm --filter backend start:render
```

## Required Environment Values

Render prompts for these because they depend on your deployed URL and provider accounts:

```bash
FRONTEND_URL=https://<your-render-service>.onrender.com
GOOGLE_OAUTH_REDIRECT_URI=https://<your-render-service>.onrender.com/api/auth/google/callback
GOOGLE_OAUTH_CLIENT_ID=<google-client-id>
GOOGLE_OAUTH_CLIENT_SECRET=<google-client-secret>
OPENAI_API_KEY=<optional>
ANTHROPIC_API_KEY=<optional>
GEMINI_API_KEY=<optional>
GROQ_API_KEY=<optional>
```

At least one LLM provider key is needed for prompt execution. The eval judge provider also needs its key.

## Google OAuth

In Google Cloud Console, add this authorized redirect URI:

```text
https://<your-render-service>.onrender.com/api/auth/google/callback
```

The frontend calls same-origin API routes through `/api`, so no separate frontend URL or CORS domain is needed in production.
