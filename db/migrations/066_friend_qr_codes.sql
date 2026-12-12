CREATE TABLE IF NOT EXISTS friend_qr_codes (
  account_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL
);

ALTER TABLE friend_qr_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON friend_qr_codes FROM PUBLIC;

DO $$
DECLARE
  app_role text;
BEGIN
  FOREACH app_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = app_role) THEN
      EXECUTE format('REVOKE ALL ON friend_qr_codes FROM %I', app_role);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE ON friend_qr_codes TO gostone_app;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
       WHERE schemaname = current_schema() AND tablename = 'friend_qr_codes'
         AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON friend_qr_codes
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;
