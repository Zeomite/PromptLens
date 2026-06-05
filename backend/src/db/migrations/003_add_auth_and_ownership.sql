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
   SET user_id = COALESCE(
     (
       SELECT p.user_id
         FROM prompt_versions pv
         JOIN prompts p ON p.id = pv.prompt_id
        WHERE pv.id = ev.prompt_version_id
     ),
     (
       SELECT ts.user_id
         FROM test_sets ts
        WHERE ts.id = ev.test_set_id
     ),
     '00000000-0000-0000-0000-000000000001'
   )
 WHERE ev.user_id IS NULL;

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
