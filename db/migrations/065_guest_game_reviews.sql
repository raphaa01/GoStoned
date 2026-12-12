CREATE TABLE IF NOT EXISTS guest_game_reviews (
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  guest_key TEXT NOT NULL CHECK (guest_key LIKE 'guest:%'),
  selected_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  account_id UUID REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (game_id, guest_key)
);

CREATE INDEX IF NOT EXISTS idx_guest_game_reviews_account
  ON guest_game_reviews(account_id, game_id) WHERE account_id IS NOT NULL;

ALTER TABLE guest_game_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON guest_game_reviews FROM PUBLIC;

DO $$
DECLARE
  app_role text;
BEGIN
  FOREACH app_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = app_role) THEN
      EXECUTE format('REVOKE ALL ON guest_game_reviews FROM %I', app_role);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE ON guest_game_reviews TO gostone_app;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
       WHERE schemaname = current_schema() AND tablename = 'guest_game_reviews'
         AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON guest_game_reviews
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;
