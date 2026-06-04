-- Provider and model columns are present in 001_init.sql for new installs.
-- This migration exists for compatibility with the requested migration sequence.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'prompt_versions'
      AND column_name = 'provider'
  ) THEN
    ALTER TABLE prompt_versions ADD COLUMN provider TEXT NOT NULL DEFAULT 'openai';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'prompt_versions'
      AND column_name = 'model'
  ) THEN
    ALTER TABLE prompt_versions ADD COLUMN model TEXT NOT NULL DEFAULT 'gpt-4o-mini';
  END IF;
END $$;
