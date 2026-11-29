SET LOCAL lock_timeout = '5s';

ALTER TABLE learn_progress ADD COLUMN IF NOT EXISTS opening_progress JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
    WHERE conrelid = 'learn_progress'::regclass AND conname = 'learn_progress_opening_progress_check') THEN
    ALTER TABLE learn_progress ADD CONSTRAINT learn_progress_opening_progress_check
      CHECK (jsonb_typeof(opening_progress) = 'object');
  END IF;
END
$$;
