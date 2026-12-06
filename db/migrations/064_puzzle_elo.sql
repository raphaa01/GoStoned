CREATE TABLE IF NOT EXISTS player_puzzle_ratings (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  rating INT NOT NULL
);

CREATE TABLE IF NOT EXISTS puzzle_ratings (
  puzzle_id UUID PRIMARY KEY REFERENCES puzzles(id) ON DELETE CASCADE,
  rating INT NOT NULL,
  rated_count INT NOT NULL DEFAULT 0 CHECK (rated_count >= 0)
);

CREATE TABLE IF NOT EXISTS puzzle_rating_results (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  puzzle_id UUID NOT NULL REFERENCES puzzles(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, puzzle_id)
);

CREATE INDEX IF NOT EXISTS idx_puzzle_rating_results_puzzle ON puzzle_rating_results (puzzle_id);

ALTER TABLE player_puzzle_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzzle_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzzle_rating_results ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON player_puzzle_ratings, puzzle_ratings, puzzle_rating_results FROM PUBLIC;

DO $$
DECLARE
  table_name text;
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON player_puzzle_ratings, puzzle_ratings, puzzle_rating_results FROM %I', role_name);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE ON player_puzzle_ratings, puzzle_ratings TO gostone_app;
    GRANT SELECT, INSERT ON puzzle_rating_results TO gostone_app;
    FOREACH table_name IN ARRAY ARRAY['player_puzzle_ratings', 'puzzle_ratings', 'puzzle_rating_results'] LOOP
      IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
        AND tablename = table_name AND policyname = 'gostone_app_server_access') THEN
        EXECUTE format('CREATE POLICY gostone_app_server_access ON %I TO gostone_app USING (true) WITH CHECK (true)', table_name);
      END IF;
    END LOOP;
  END IF;
END
$$;
