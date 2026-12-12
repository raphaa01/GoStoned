CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS schema_migrations (
  filename TEXT PRIMARY KEY,
  applied_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  display_name TEXT,
  avatar_style TEXT NOT NULL DEFAULT 'kifu-classic'
    CHECK (avatar_style IN ('kifu-classic', 'urushi-mon')),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower
  ON users(LOWER(username));

CREATE TABLE IF NOT EXISTS auth_identities (
  provider TEXT NOT NULL CHECK (provider IN ('google', 'apple')),
  provider_subject TEXT NOT NULL CHECK (CHAR_LENGTH(provider_subject) BETWEEN 1 AND 255),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT CHECK (email IS NULL OR CHAR_LENGTH(email) <= 320),
  email_verified BOOLEAN NOT NULL DEFAULT false,
  username_confirmed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  last_login_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (provider, provider_subject),
  UNIQUE (user_id, provider),
  CHECK (updated_at >= created_at AND last_login_at >= created_at)
);

CREATE TABLE IF NOT EXISTS oauth_registration_intents (
  token_hash TEXT PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  provider TEXT NOT NULL CHECK (provider IN ('google', 'apple')),
  provider_subject TEXT NOT NULL CHECK (CHAR_LENGTH(provider_subject) BETWEEN 1 AND 255),
  email TEXT CHECK (email IS NULL OR CHAR_LENGTH(email) <= 320),
  email_verified BOOLEAN NOT NULL DEFAULT false,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  expires_at TIMESTAMPTZ NOT NULL,
  UNIQUE (provider, provider_subject),
  UNIQUE (user_id),
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_oauth_registration_intents_expires
  ON oauth_registration_intents(expires_at);

CREATE TABLE IF NOT EXISTS mobile_oauth_handoffs (
  code_hash TEXT PRIMARY KEY CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  code_challenge TEXT NOT NULL CHECK (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
  provider TEXT NOT NULL CHECK (provider IN ('google', 'apple')),
  provider_subject TEXT NOT NULL CHECK (CHAR_LENGTH(provider_subject) BETWEEN 1 AND 255),
  email TEXT CHECK (email IS NULL OR CHAR_LENGTH(email) <= 320),
  email_verified BOOLEAN NOT NULL DEFAULT false,
  display_name TEXT CHECK (display_name IS NULL OR CHAR_LENGTH(display_name) <= 255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  expires_at TIMESTAMPTZ NOT NULL,
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_mobile_oauth_handoffs_expires
  ON mobile_oauth_handoffs(expires_at);

CREATE TABLE IF NOT EXISTS games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_size INT NOT NULL CHECK (board_size IN (9, 13, 19)),
  black_player_key TEXT NOT NULL,
  white_player_key TEXT NOT NULL,
  winner_key TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'finished')),
  game_type TEXT NOT NULL DEFAULT 'matchmaking'
    CHECK (game_type IN ('matchmaking', 'friendly')),
  result TEXT,
  komi NUMERIC(4,1) NOT NULL DEFAULT 6.5,
  rules TEXT NOT NULL DEFAULT 'japanese',
  phase TEXT NOT NULL DEFAULT 'play' CHECK (phase IN ('play', 'scoring')),
  to_move TEXT DEFAULT 'black' CHECK (to_move IN ('black', 'white')),
  consecutive_passes INT NOT NULL DEFAULT 0 CHECK (consecutive_passes BETWEEN 0 AND 2),
  scoring_revision INT NOT NULL DEFAULT 0 CHECK (scoring_revision >= 0),
  rules_profile TEXT NOT NULL DEFAULT 'japanese-1989-gostone-v1'
    CHECK (rules_profile IN ('legacy-immediate-area', 'chinese-2002-gostone-v1', 'japanese-1989-gostone-v1')),
  scoring_method TEXT NOT NULL DEFAULT 'territory' CHECK (scoring_method IN ('area', 'territory')),
  handicap INT NOT NULL DEFAULT 0 CHECK (handicap = 0),
  finish_reason TEXT CHECK (finish_reason IN ('score', 'resignation', 'timeout', 'legacy_score')),
  last_resume_claim TEXT,
  last_resume_by TEXT,
  last_resume_x INT,
  last_resume_y INT,
  time_control TEXT NOT NULL DEFAULT 'rapid'
    CHECK (time_control IN ('blitz', 'rapid', 'classic')),
  main_time_seconds INT NOT NULL DEFAULT 600 CHECK (main_time_seconds > 0),
  byo_yomi_periods INT NOT NULL DEFAULT 5 CHECK (byo_yomi_periods > 0),
  byo_yomi_seconds INT NOT NULL DEFAULT 30 CHECK (byo_yomi_seconds > 0),
  black_time_remaining_ms BIGINT NOT NULL DEFAULT 600000
    CHECK (black_time_remaining_ms >= 0),
  white_time_remaining_ms BIGINT NOT NULL DEFAULT 600000
    CHECK (white_time_remaining_ms >= 0),
  black_periods_remaining INT NOT NULL DEFAULT 5 CHECK (black_periods_remaining >= 0),
  white_periods_remaining INT NOT NULL DEFAULT 5 CHECK (white_periods_remaining >= 0),
  turn_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  version INT NOT NULL DEFAULT 0,
  started_at TIMESTAMP DEFAULT NOW(),
  finished_at TIMESTAMP,
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS moves (
  id BIGSERIAL PRIMARY KEY,
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  move_number INT NOT NULL,
  color TEXT NOT NULL CHECK (color IN ('black', 'white')),
  x INT,
  y INT,
  is_pass BOOLEAN DEFAULT false,
  board_hash TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (game_id, move_number),
  CONSTRAINT moves_board_hash_required_check CHECK (board_hash IS NOT NULL),
  CHECK (
    (is_pass = true AND x IS NULL AND y IS NULL)
    OR
    (is_pass = false AND x IS NOT NULL AND y IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS game_share_links (
  game_id UUID PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  created_by_player_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_game_share_links_token ON game_share_links(token);

REVOKE ALL ON game_share_links FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE ON game_share_links TO gostone_app;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
       WHERE schemaname = 'public' AND tablename = 'game_share_links'
         AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON game_share_links
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS game_scoring_state (
  game_id UUID PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  board_hash TEXT NOT NULL,
  stopped_move_number INT NOT NULL CHECK (stopped_move_number >= 2),
  revision INT NOT NULL CHECK (revision > 0),
  rules TEXT NOT NULL CHECK (rules IN ('chinese', 'japanese')),
  rules_profile TEXT NOT NULL CHECK (rules_profile IN ('chinese-2002-gostone-v1', 'japanese-1989-gostone-v1')),
  scoring_method TEXT NOT NULL CHECK (scoring_method IN ('area', 'territory')),
  komi NUMERIC(4,1) NOT NULL,
  handicap INT NOT NULL CHECK (handicap = 0),
  fallback_to_move TEXT NOT NULL CHECK (fallback_to_move IN ('black', 'white')),
  expires_at TIMESTAMPTZ NOT NULL,
  black_confirmed_revision INT,
  white_confirmed_revision INT,
  black_confirmed_at TIMESTAMPTZ,
  white_confirmed_at TIMESTAMPTZ,
  scored_board_hash TEXT,
  black_stones INT,
  white_stones INT,
  black_territory INT,
  white_territory INT,
  neutral_points INT,
  black_dead_stones INT,
  white_dead_stones INT,
  black_total NUMERIC(6,1),
  white_total NUMERIC(6,1),
  result TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finalized_at TIMESTAMPTZ,
  CHECK (black_stones IS NULL OR black_stones >= 0),
  CHECK (white_stones IS NULL OR white_stones >= 0),
  CHECK (black_territory IS NULL OR black_territory >= 0),
  CHECK (white_territory IS NULL OR white_territory >= 0),
  CHECK (neutral_points IS NULL OR neutral_points >= 0),
  CHECK (black_dead_stones IS NULL OR black_dead_stones >= 0),
  CHECK (white_dead_stones IS NULL OR white_dead_stones >= 0),
  CHECK (black_confirmed_revision IS NULL OR black_confirmed_revision = revision),
  CHECK (white_confirmed_revision IS NULL OR white_confirmed_revision = revision),
  CHECK ((black_confirmed_revision IS NULL) = (black_confirmed_at IS NULL)),
  CHECK ((white_confirmed_revision IS NULL) = (white_confirmed_at IS NULL)),
  CHECK (expires_at > started_at),
  CHECK (
    finalized_at IS NULL
    OR (
      black_confirmed_revision IS NOT NULL
      AND white_confirmed_revision IS NOT NULL
      AND black_confirmed_revision = revision
      AND white_confirmed_revision = revision
    )
  ),
  CHECK (
    (
      scored_board_hash IS NULL AND black_stones IS NULL AND white_stones IS NULL
      AND black_territory IS NULL AND white_territory IS NULL AND neutral_points IS NULL
      AND black_dead_stones IS NULL AND white_dead_stones IS NULL
      AND black_total IS NULL AND white_total IS NULL AND result IS NULL
      AND finalized_at IS NULL
    )
    OR
    (
      scored_board_hash IS NOT NULL AND black_stones IS NOT NULL AND white_stones IS NOT NULL
      AND black_territory IS NOT NULL AND white_territory IS NOT NULL
      AND neutral_points IS NOT NULL AND black_dead_stones IS NOT NULL
      AND white_dead_stones IS NOT NULL AND black_total IS NOT NULL
      AND white_total IS NOT NULL AND result IS NOT NULL AND finalized_at IS NOT NULL
    )
  )
);

CREATE TABLE IF NOT EXISTS game_dead_stones (
  game_id UUID NOT NULL REFERENCES game_scoring_state(game_id) ON DELETE CASCADE,
  x INT NOT NULL CHECK (x BETWEEN 0 AND 18),
  y INT NOT NULL CHECK (y BETWEEN 0 AND 18),
  color TEXT NOT NULL CHECK (color IN ('black', 'white')),
  marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (game_id, x, y)
);

CREATE TABLE IF NOT EXISTS game_takeback_requests (
  game_id UUID PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  move_number INT NOT NULL CHECK (move_number > 0),
  requested_by_color TEXT NOT NULL CHECK (requested_by_color IN ('black', 'white')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE game_takeback_requests ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON game_takeback_requests FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON game_takeback_requests FROM authenticated;
  END IF;
END
$$;

-- Retain the scoring snapshot and decision that caused agreement
-- scoring to resume play. The current game row keeps the latest summary for
-- API compatibility; compatible application versions append each later
-- scoring resumption here without inventing history for older games.
CREATE TABLE IF NOT EXISTS game_scoring_resume_events (
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  scoring_revision INT NOT NULL CHECK (scoring_revision > 0),
  board_hash TEXT NOT NULL,
  stopped_move_number INT NOT NULL CHECK (stopped_move_number >= 2),
  rules TEXT NOT NULL CHECK (rules = 'chinese'),
  rules_profile TEXT NOT NULL CHECK (rules_profile = 'chinese-2002-gostone-v1'),
  scoring_method TEXT NOT NULL CHECK (scoring_method = 'area'),
  komi NUMERIC(4,1) NOT NULL CHECK (komi = 7.5),
  handicap INT NOT NULL CHECK (handicap = 0),
  fallback_to_move TEXT NOT NULL CHECK (fallback_to_move IN ('black', 'white')),
  scoring_expires_at TIMESTAMPTZ NOT NULL,
  resume_claim TEXT NOT NULL CHECK (resume_claim IN ('dead', 'alive', 'deadline')),
  requested_by_color TEXT CHECK (requested_by_color IN ('black', 'white')),
  disputed_x INT CHECK (disputed_x BETWEEN 0 AND 18),
  disputed_y INT CHECK (disputed_y BETWEEN 0 AND 18),
  resumed_to_move TEXT NOT NULL CHECK (resumed_to_move IN ('black', 'white')),
  resumed_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT game_scoring_resume_events_pkey PRIMARY KEY (game_id, scoring_revision),
  CONSTRAINT game_scoring_resume_events_claim_shape_check CHECK (
    (
      resume_claim = 'dead'
      AND requested_by_color IS NOT NULL
      AND disputed_x IS NOT NULL AND disputed_y IS NOT NULL
      AND resumed_to_move = requested_by_color
      AND resumed_at < scoring_expires_at
    )
    OR
    (
      resume_claim = 'alive'
      AND requested_by_color IS NOT NULL
      AND disputed_x IS NOT NULL AND disputed_y IS NOT NULL
      AND resumed_to_move <> requested_by_color
      AND resumed_at < scoring_expires_at
    )
    OR
    (
      resume_claim = 'deadline'
      AND requested_by_color IS NULL
      AND disputed_x IS NULL AND disputed_y IS NULL
      AND resumed_to_move = fallback_to_move
      AND scoring_expires_at <= resumed_at
    )
  )
);

-- Japanese scoring intentionally has no automatic response deadline or
-- fallback turn. A future service must either settle by mutual agreement or
-- resume actual play with the requester's opponent moving first.
-- proposal_hash is the lowercase SHA-256 of the versioned canonical
-- japanese-settlement-proposal-v1 serialization defined by the policy contract.
CREATE TABLE IF NOT EXISTS game_japanese_scoring_state (
  game_id UUID PRIMARY KEY,
  board_hash TEXT NOT NULL,
  stopped_move_number INT NOT NULL CHECK (stopped_move_number >= 2),
  revision INT NOT NULL CHECK (revision > 0),
  proposal_hash TEXT NOT NULL CHECK (proposal_hash ~ '^[0-9a-f]{64}$'),
  rules TEXT NOT NULL DEFAULT 'japanese' CHECK (rules = 'japanese'),
  rules_profile TEXT NOT NULL DEFAULT 'japanese-1989-gostone-v1'
    CHECK (rules_profile = 'japanese-1989-gostone-v1'),
  scoring_method TEXT NOT NULL DEFAULT 'territory'
    CHECK (scoring_method = 'territory'),
  komi NUMERIC(4,1) NOT NULL DEFAULT 6.5 CHECK (komi = 6.5),
  handicap INT NOT NULL DEFAULT 0 CHECK (handicap = 0),
  captured_white_by_black_at_stop INT NOT NULL
    CHECK (captured_white_by_black_at_stop >= 0),
  captured_black_by_white_at_stop INT NOT NULL
    CHECK (captured_black_by_white_at_stop >= 0),
  black_confirmed_revision INT,
  white_confirmed_revision INT,
  black_confirmed_proposal_hash TEXT,
  white_confirmed_proposal_hash TEXT,
  black_confirmed_at TIMESTAMPTZ,
  white_confirmed_at TIMESTAMPTZ,
  scored_board_hash TEXT,
  scored_proposal_hash TEXT,
  living_black_stones INT,
  living_white_stones INT,
  black_territory INT,
  white_territory INT,
  dame_points INT,
  territory_excluded_by_agreement INT,
  dead_black_stones INT,
  dead_white_stones INT,
  black_prisoners_final INT,
  white_prisoners_final INT,
  black_total NUMERIC(6,1),
  white_total NUMERIC(6,1),
  outcome_kind TEXT,
  winner TEXT,
  margin NUMERIC(6,1),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finalized_at TIMESTAMPTZ,
  UNIQUE (game_id, revision, proposal_hash),
  CHECK (
    (
      black_confirmed_revision IS NULL
      AND black_confirmed_proposal_hash IS NULL
      AND black_confirmed_at IS NULL
    )
    OR
    (
      black_confirmed_revision IS NOT NULL
      AND black_confirmed_revision = revision
      AND black_confirmed_proposal_hash IS NOT NULL
      AND black_confirmed_proposal_hash = proposal_hash
      AND black_confirmed_at IS NOT NULL
    )
  ),
  CHECK (
    (
      white_confirmed_revision IS NULL
      AND white_confirmed_proposal_hash IS NULL
      AND white_confirmed_at IS NULL
    )
    OR
    (
      white_confirmed_revision IS NOT NULL
      AND white_confirmed_revision = revision
      AND white_confirmed_proposal_hash IS NOT NULL
      AND white_confirmed_proposal_hash = proposal_hash
      AND white_confirmed_at IS NOT NULL
    )
  ),
  CHECK (living_black_stones IS NULL OR living_black_stones >= 0),
  CHECK (living_white_stones IS NULL OR living_white_stones >= 0),
  CHECK (black_territory IS NULL OR black_territory >= 0),
  CHECK (white_territory IS NULL OR white_territory >= 0),
  CHECK (dame_points IS NULL OR dame_points >= 0),
  CHECK (
    territory_excluded_by_agreement IS NULL
    OR territory_excluded_by_agreement >= 0
  ),
  CHECK (dead_black_stones IS NULL OR dead_black_stones >= 0),
  CHECK (dead_white_stones IS NULL OR dead_white_stones >= 0),
  CHECK (black_prisoners_final IS NULL OR black_prisoners_final >= 0),
  CHECK (white_prisoners_final IS NULL OR white_prisoners_final >= 0),
  CHECK (black_total IS NULL OR black_total >= 0),
  CHECK (white_total IS NULL OR white_total >= 0),
  CHECK (margin IS NULL OR margin >= 0),
  CHECK (outcome_kind IS NULL OR outcome_kind IN ('points', 'jigo')),
  CHECK (winner IS NULL OR winner IN ('black', 'white')),
  CHECK (
    finalized_at IS NULL
    OR (
      black_confirmed_revision IS NOT NULL
      AND black_confirmed_revision = revision
      AND white_confirmed_revision IS NOT NULL
      AND white_confirmed_revision = revision
      AND black_confirmed_proposal_hash IS NOT NULL
      AND black_confirmed_proposal_hash = proposal_hash
      AND white_confirmed_proposal_hash IS NOT NULL
      AND white_confirmed_proposal_hash = proposal_hash
      AND black_confirmed_at IS NOT NULL
      AND white_confirmed_at IS NOT NULL
    )
  ),
  CHECK (
    (
      scored_board_hash IS NULL AND scored_proposal_hash IS NULL
      AND living_black_stones IS NULL AND living_white_stones IS NULL
      AND black_territory IS NULL AND white_territory IS NULL
      AND dame_points IS NULL AND territory_excluded_by_agreement IS NULL
      AND dead_black_stones IS NULL AND dead_white_stones IS NULL
      AND black_prisoners_final IS NULL AND white_prisoners_final IS NULL
      AND black_total IS NULL AND white_total IS NULL
      AND outcome_kind IS NULL AND winner IS NULL AND margin IS NULL
      AND finalized_at IS NULL
    )
    OR
    (
      scored_board_hash IS NOT NULL
      AND scored_proposal_hash IS NOT NULL
      AND scored_proposal_hash = proposal_hash
      AND living_black_stones IS NOT NULL AND living_white_stones IS NOT NULL
      AND black_territory IS NOT NULL AND white_territory IS NOT NULL
      AND dame_points IS NOT NULL AND territory_excluded_by_agreement IS NOT NULL
      AND dead_black_stones IS NOT NULL AND dead_white_stones IS NOT NULL
      AND black_prisoners_final IS NOT NULL AND white_prisoners_final IS NOT NULL
      AND black_total IS NOT NULL AND white_total IS NOT NULL
      AND outcome_kind IS NOT NULL AND margin IS NOT NULL
      AND finalized_at IS NOT NULL
      AND black_prisoners_final = captured_white_by_black_at_stop + dead_white_stones
      AND white_prisoners_final = captured_black_by_white_at_stop + dead_black_stones
      AND black_total = black_territory + black_prisoners_final
      AND white_total = white_territory + white_prisoners_final + komi
      AND margin = ABS(black_total - white_total)
      AND (
        (
          outcome_kind = 'jigo'
          AND winner IS NULL
          AND black_total = white_total
          AND margin = 0
        )
        OR
        (
          outcome_kind = 'points'
          AND winner IS NOT NULL
          AND winner = CASE WHEN black_total > white_total THEN 'black' ELSE 'white' END
          AND black_total <> white_total
          AND margin > 0
        )
      )
    )
  )
);

CREATE TABLE IF NOT EXISTS game_japanese_dead_stones (
  game_id UUID NOT NULL,
  revision INT NOT NULL CHECK (revision > 0),
  proposal_hash TEXT NOT NULL CHECK (proposal_hash ~ '^[0-9a-f]{64}$'),
  x INT NOT NULL CHECK (x BETWEEN 0 AND 18),
  y INT NOT NULL CHECK (y BETWEEN 0 AND 18),
  color TEXT NOT NULL CHECK (color IN ('black', 'white')),
  marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (game_id, x, y),
  FOREIGN KEY (game_id, revision, proposal_hash)
    REFERENCES game_japanese_scoring_state(game_id, revision, proposal_hash)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS game_japanese_neutral_region_seeds (
  game_id UUID NOT NULL,
  revision INT NOT NULL CHECK (revision > 0),
  proposal_hash TEXT NOT NULL CHECK (proposal_hash ~ '^[0-9a-f]{64}$'),
  x INT NOT NULL CHECK (x BETWEEN 0 AND 18),
  y INT NOT NULL CHECK (y BETWEEN 0 AND 18),
  marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (game_id, x, y),
  FOREIGN KEY (game_id, revision, proposal_hash)
    REFERENCES game_japanese_scoring_state(game_id, revision, proposal_hash)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS matchmaking_queue (
  player_key TEXT PRIMARY KEY,
  board_size INT NOT NULL CHECK (board_size IN (9, 13, 19)),
  time_control TEXT NOT NULL DEFAULT 'rapid'
    CHECK (time_control IN ('blitz', 'rapid', 'classic')),
  rules_profile TEXT NOT NULL DEFAULT 'japanese-1989-gostone-v1',
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'matched')),
  game_id UUID REFERENCES games(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT matchmaking_queue_rules_profile_compatibility_check CHECK (
    rules_profile IN ('legacy-immediate-area', 'chinese-2002-gostone-v1')
  )
);

CREATE TABLE IF NOT EXISTS player_stats (
  player_key TEXT NOT NULL,
  board_size INT NOT NULL CHECK (board_size IN (9, 13, 19)),
  games INT NOT NULL DEFAULT 0,
  wins INT NOT NULL DEFAULT 0,
  losses INT NOT NULL DEFAULT 0,
  draws INT NOT NULL DEFAULT 0,
  rating INT NOT NULL DEFAULT 1200,
  highest_rating INT NOT NULL DEFAULT 1200,
  updated_at TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (player_key, board_size)
);

CREATE TABLE IF NOT EXISTS player_rating_history (
  id BIGSERIAL PRIMARY KEY,
  player_key TEXT NOT NULL,
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  board_size INT NOT NULL CHECK (board_size IN (9, 13, 19)),
  rating_before INT NOT NULL CHECK (rating_before >= 100),
  rating_after INT NOT NULL CHECK (rating_after >= 100),
  rating_change INT NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('win', 'loss', 'draw')),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player_key, game_id),
  CHECK (rating_change = rating_after - rating_before)
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS guest_sessions (
  guest_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  key_hash TEXT PRIMARY KEY,
  attempts INT NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  blocked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS game_messages (
  id BIGSERIAL PRIMARY KEY,
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  player_key TEXT NOT NULL,
  message TEXT NOT NULL CHECK (
    CHAR_LENGTH(BTRIM(message)) BETWEEN 1 AND 500
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  responded_at TIMESTAMPTZ,
  CHECK (requester_id <> addressee_id),
  CHECK (updated_at >= created_at),
  CHECK (
    (status = 'pending' AND responded_at IS NULL)
    OR (status = 'accepted' AND responded_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS friendships_unique_pair
  ON friendships (
    LEAST(requester_id::text, addressee_id::text),
    GREATEST(requester_id::text, addressee_id::text)
  );

CREATE INDEX IF NOT EXISTS friendships_addressee_pending
  ON friendships(addressee_id, created_at DESC)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS friendships_requester_status
  ON friendships(requester_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS friend_messages (
  id BIGSERIAL PRIMARY KEY,
  friendship_id UUID NOT NULL REFERENCES friendships(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK (CHAR_LENGTH(BTRIM(message)) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  read_at TIMESTAMPTZ,
  CHECK (read_at IS NULL OR read_at >= created_at)
);

CREATE INDEX IF NOT EXISTS friend_messages_conversation
  ON friend_messages(friendship_id, id DESC);

CREATE INDEX IF NOT EXISTS friend_messages_unread
  ON friend_messages(friendship_id, sender_id, id)
  WHERE read_at IS NULL;

CREATE INDEX IF NOT EXISTS friend_messages_sender
  ON friend_messages(sender_id);

CREATE TABLE IF NOT EXISTS friend_game_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  friendship_id UUID NOT NULL REFERENCES friendships(id) ON DELETE CASCADE,
  inviter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invitee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  board_size INT NOT NULL CHECK (board_size IN (9, 13, 19)),
  time_control TEXT NOT NULL CHECK (time_control IN ('blitz', 'rapid', 'classic')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  game_id UUID REFERENCES games(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  expires_at TIMESTAMPTZ NOT NULL,
  responded_at TIMESTAMPTZ,
  CHECK (inviter_id <> invitee_id),
  CHECK (expires_at > created_at),
  CHECK (
    (status = 'pending' AND responded_at IS NULL AND game_id IS NULL)
    OR (status = 'accepted' AND responded_at IS NOT NULL AND game_id IS NOT NULL)
    OR (status IN ('declined', 'cancelled', 'expired')
        AND responded_at IS NOT NULL AND game_id IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS friend_game_invites_one_pending_pair
  ON friend_game_invites(
    LEAST(inviter_id::TEXT, invitee_id::TEXT),
    GREATEST(inviter_id::TEXT, invitee_id::TEXT)
  )
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS friend_game_invites_participant_activity
  ON friend_game_invites(invitee_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS friend_game_invites_inviter_activity
  ON friend_game_invites(inviter_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS friend_game_invites_friendship
  ON friend_game_invites(friendship_id);

CREATE INDEX IF NOT EXISTS friend_game_invites_game
  ON friend_game_invites(game_id)
  WHERE game_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS player_blocks (
  blocker_key TEXT NOT NULL,
  blocked_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT player_blocks_pkey PRIMARY KEY (blocker_key, blocked_key),
  CONSTRAINT player_blocks_distinct_players_check CHECK (blocker_key <> blocked_key),
  CONSTRAINT player_blocks_key_bounds_check CHECK (
    blocker_key ~ '^(user|guest):[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    AND blocked_key ~ '^(user|guest):[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  )
);

CREATE TABLE IF NOT EXISTS player_reports (
  game_id UUID NOT NULL,
  reporter_key TEXT NOT NULL,
  reported_key TEXT NOT NULL,
  category_code TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT player_reports_pkey PRIMARY KEY (game_id, reporter_key),
  CONSTRAINT player_reports_game_fk FOREIGN KEY (game_id)
    REFERENCES games(id) ON DELETE RESTRICT,
  CONSTRAINT player_reports_distinct_players_check CHECK (reporter_key <> reported_key),
  CONSTRAINT player_reports_key_bounds_check CHECK (
    reporter_key ~ '^(user|guest):[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    AND reported_key ~ '^(user|guest):[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  ),
  CONSTRAINT player_reports_category_check CHECK (
    category_code IN (
      'abuse_or_hate',
      'threat_or_sexual_safety',
      'fair_play',
      'stalling_or_abandonment',
      'spam_scam_or_identity',
      'other'
    )
  )
);

-- Keep the bootstrap idempotent when an early local prototype already created tables.
ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW();
ALTER TABLE games ADD COLUMN IF NOT EXISTS result TEXT;
ALTER TABLE games ADD COLUMN IF NOT EXISTS komi NUMERIC(4,1) NOT NULL DEFAULT 7.5;
ALTER TABLE games ADD COLUMN IF NOT EXISTS rules TEXT NOT NULL DEFAULT 'chinese';
ALTER TABLE games ADD COLUMN IF NOT EXISTS phase TEXT NOT NULL DEFAULT 'play';
ALTER TABLE games ADD COLUMN IF NOT EXISTS to_move TEXT;
ALTER TABLE games ADD COLUMN IF NOT EXISTS consecutive_passes INT NOT NULL DEFAULT 0;
ALTER TABLE games ADD COLUMN IF NOT EXISTS scoring_revision INT NOT NULL DEFAULT 0;
ALTER TABLE games ADD COLUMN IF NOT EXISTS rules_profile TEXT;
ALTER TABLE games ADD COLUMN IF NOT EXISTS scoring_method TEXT NOT NULL DEFAULT 'area';
ALTER TABLE games ADD COLUMN IF NOT EXISTS handicap INT NOT NULL DEFAULT 0;
ALTER TABLE games ADD COLUMN IF NOT EXISTS finish_reason TEXT;
ALTER TABLE games ADD COLUMN IF NOT EXISTS last_resume_claim TEXT;
ALTER TABLE games ADD COLUMN IF NOT EXISTS last_resume_by TEXT;
ALTER TABLE games ADD COLUMN IF NOT EXISTS last_resume_x INT;
ALTER TABLE games ADD COLUMN IF NOT EXISTS last_resume_y INT;
ALTER TABLE games ADD COLUMN IF NOT EXISTS time_control TEXT NOT NULL DEFAULT 'rapid';
ALTER TABLE games ADD COLUMN IF NOT EXISTS main_time_seconds INT NOT NULL DEFAULT 600;
ALTER TABLE games ADD COLUMN IF NOT EXISTS byo_yomi_periods INT NOT NULL DEFAULT 5;
ALTER TABLE games ADD COLUMN IF NOT EXISTS byo_yomi_seconds INT NOT NULL DEFAULT 30;
ALTER TABLE games ADD COLUMN IF NOT EXISTS black_time_remaining_ms BIGINT NOT NULL DEFAULT 600000;
ALTER TABLE games ADD COLUMN IF NOT EXISTS white_time_remaining_ms BIGINT NOT NULL DEFAULT 600000;
ALTER TABLE games ADD COLUMN IF NOT EXISTS black_periods_remaining INT NOT NULL DEFAULT 5;
ALTER TABLE games ADD COLUMN IF NOT EXISTS white_periods_remaining INT NOT NULL DEFAULT 5;
ALTER TABLE games ADD COLUMN IF NOT EXISTS turn_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE games ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 0;
ALTER TABLE games ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW();
ALTER TABLE games ADD COLUMN IF NOT EXISTS game_type TEXT NOT NULL DEFAULT 'matchmaking';
ALTER TABLE games ALTER COLUMN komi SET DEFAULT 7.5;
ALTER TABLE moves ADD COLUMN IF NOT EXISTS board_hash TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'games_game_type_check'
       AND conrelid = 'public.games'::regclass
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_game_type_check
      CHECK (game_type IN ('matchmaking', 'friendly'));
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'moves_board_hash_required_check'
       AND conrelid = 'public.moves'::regclass
  ) THEN
    -- Historical rows from before migration 002 may remain NULL. PostgreSQL
    -- still enforces a NOT VALID CHECK for every subsequent insert or update.
    ALTER TABLE public.moves
      ADD CONSTRAINT moves_board_hash_required_check
      CHECK (board_hash IS NOT NULL) NOT VALID;
  END IF;
END
$$;

ALTER TABLE matchmaking_queue ADD COLUMN IF NOT EXISTS time_control TEXT NOT NULL DEFAULT 'rapid';
ALTER TABLE matchmaking_queue
  ADD COLUMN IF NOT EXISTS rules_profile TEXT NOT NULL
    DEFAULT 'chinese-2002-gostone-v1';

UPDATE games g
   SET to_move = CASE
     WHEN (SELECT COUNT(*) FROM moves m WHERE m.game_id = g.id) % 2 = 0
       THEN 'black'
     ELSE 'white'
   END
 WHERE g.status = 'active'
   AND g.to_move IS NULL;

ALTER TABLE games ALTER COLUMN to_move SET DEFAULT 'black';

UPDATE games
   SET rules_profile = 'legacy-immediate-area'
 WHERE rules_profile IS NULL;

ALTER TABLE games
  -- Keep schema application backward-compatible with application instances
  -- that predate scoring agreement. New matchmaking opts in explicitly.
  ALTER COLUMN rules_profile SET DEFAULT 'legacy-immediate-area',
  ALTER COLUMN rules_profile SET NOT NULL;

UPDATE matchmaking_queue AS queue
   SET rules_profile = games.rules_profile
  FROM games
 WHERE queue.status = 'matched'
   AND queue.game_id = games.id;

UPDATE matchmaking_queue
   SET rules_profile = 'chinese-2002-gostone-v1'
 WHERE status = 'waiting';

-- Preserve mixed-version rollout compatibility while keeping matched queue
-- metadata truthful. Waiting rows may retain either supported Chinese profile;
-- current writers explicitly request the current profile.
CREATE OR REPLACE FUNCTION public.enforce_matchmaking_rules_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  linked_profile TEXT;
BEGIN
  IF NEW.status = 'matched' THEN
    SELECT rules_profile
      INTO linked_profile
      FROM public.games
     WHERE id = NEW.game_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Matched queue row must reference an existing game.'
        USING ERRCODE = '23503';
    END IF;
    NEW.rules_profile := linked_profile;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION public.enforce_matchmaking_rules_profile() FROM PUBLIC;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
     WHERE tgname = 'matchmaking_rules_profile_guard'
       AND tgrelid = 'public.matchmaking_queue'::regclass
       AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER matchmaking_rules_profile_guard
      BEFORE INSERT OR UPDATE OF status, game_id, rules_profile
      ON public.matchmaking_queue
      FOR EACH ROW
      EXECUTE FUNCTION public.enforce_matchmaking_rules_profile();
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.guard_game_rules_identity_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF (
    NEW.rules IS DISTINCT FROM OLD.rules
    OR NEW.rules_profile IS DISTINCT FROM OLD.rules_profile
    OR NEW.scoring_method IS DISTINCT FROM OLD.scoring_method
    OR NEW.komi IS DISTINCT FROM OLD.komi
    OR NEW.handicap IS DISTINCT FROM OLD.handicap
  ) THEN
    RAISE EXCEPTION 'A game rules identity cannot change after creation.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.guard_game_scoring_resume_event_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' THEN
    RAISE EXCEPTION 'Game scoring resume evidence is append-only.'
      USING ERRCODE = '23514';
  END IF;
  -- Permit the database-owned cascade only after its parent game is gone.
  IF TG_OP = 'DELETE' THEN
    PERFORM 1 FROM public.games WHERE id = OLD.game_id;
    IF NOT FOUND THEN
      RETURN OLD;
    END IF;
  END IF;
  RAISE EXCEPTION 'Game scoring resume evidence is append-only.'
    USING ERRCODE = '23514';
END
$$;

CREATE OR REPLACE FUNCTION public.validate_game_scoring_resume_event_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  snapshot RECORD;
BEGIN
  SELECT
      game.board_size,
      game.status,
      game.phase,
      game.scoring_revision AS game_scoring_revision,
      game.rules,
      game.rules_profile,
      game.scoring_method,
      game.komi,
      game.handicap,
      scoring.board_hash,
      scoring.stopped_move_number,
      scoring.revision AS snapshot_revision,
      scoring.fallback_to_move,
      scoring.expires_at
    INTO snapshot
    FROM public.games AS game
    JOIN public.game_scoring_state AS scoring ON scoring.game_id = game.id
   WHERE game.id = NEW.game_id
   FOR SHARE OF game, scoring;

  IF NOT FOUND
    OR snapshot.status <> 'active'
    OR snapshot.phase <> 'scoring'
    OR NEW.scoring_revision IS DISTINCT FROM snapshot.game_scoring_revision
    OR NEW.scoring_revision IS DISTINCT FROM snapshot.snapshot_revision
    OR NEW.board_hash IS DISTINCT FROM snapshot.board_hash
    OR NEW.stopped_move_number IS DISTINCT FROM snapshot.stopped_move_number
    OR NEW.rules IS DISTINCT FROM snapshot.rules
    OR NEW.rules_profile IS DISTINCT FROM snapshot.rules_profile
    OR NEW.scoring_method IS DISTINCT FROM snapshot.scoring_method
    OR NEW.komi IS DISTINCT FROM snapshot.komi
    OR NEW.handicap IS DISTINCT FROM snapshot.handicap
    OR NEW.fallback_to_move IS DISTINCT FROM snapshot.fallback_to_move
    OR NEW.scoring_expires_at IS DISTINCT FROM snapshot.expires_at
  THEN
    RAISE EXCEPTION 'Resume evidence must match the active scoring snapshot.'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.disputed_x IS NOT NULL AND (
    NEW.disputed_x < 0 OR NEW.disputed_x >= snapshot.board_size
    OR NEW.disputed_y < 0 OR NEW.disputed_y >= snapshot.board_size
  ) THEN
    RAISE EXCEPTION 'Resume evidence coordinates are outside the game board.'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.resume_claim IN ('dead', 'alive') AND NOT EXISTS (
    SELECT 1
      FROM public.game_dead_stones AS dead_stone
     WHERE dead_stone.game_id = NEW.game_id
       AND dead_stone.x = NEW.disputed_x
       AND dead_stone.y = NEW.disputed_y
  ) THEN
    RAISE EXCEPTION 'Resume evidence must identify a marked dead stone.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.validate_game_scoring_resume_event_commit()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  lifecycle RECORD;
BEGIN
  SELECT
      game.status,
      game.phase,
      game.to_move,
      game.finish_reason,
      game.scoring_revision,
      game.last_resume_claim,
      game.last_resume_by,
      game.last_resume_x,
      game.last_resume_y,
      EXISTS (
        SELECT 1
          FROM public.game_scoring_state AS scoring
         WHERE scoring.game_id = game.id
      ) AS has_scoring_state
    INTO lifecycle
    FROM public.games AS game
   WHERE game.id = NEW.game_id;

  IF NOT FOUND
    OR NOT (
      (
        lifecycle.status = 'active'
        AND lifecycle.phase = 'play'
        AND lifecycle.to_move IS NOT DISTINCT FROM NEW.resumed_to_move
      )
      OR
      (
        lifecycle.status = 'finished'
        AND lifecycle.phase = 'play'
        AND lifecycle.to_move IS NULL
        AND lifecycle.finish_reason IN ('resignation', 'timeout')
      )
    )
    OR lifecycle.scoring_revision IS DISTINCT FROM NEW.scoring_revision + 1
    OR lifecycle.last_resume_claim IS DISTINCT FROM NEW.resume_claim
    OR lifecycle.last_resume_by IS DISTINCT FROM NEW.requested_by_color
    OR lifecycle.last_resume_x IS DISTINCT FROM NEW.disputed_x
    OR lifecycle.last_resume_y IS DISTINCT FROM NEW.disputed_y
    OR lifecycle.has_scoring_state
  THEN
    RAISE EXCEPTION 'Resume evidence requires a completed scoring-to-play transition.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NULL;
END
$$;

REVOKE ALL ON FUNCTION public.guard_game_rules_identity_mutation() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_game_scoring_resume_event_mutation() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_game_scoring_resume_event_insert() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_game_scoring_resume_event_commit() FROM PUBLIC;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
     WHERE tgname = 'game_rules_identity_mutation_guard'
       AND tgrelid = 'public.games'::regclass
       AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER game_rules_identity_mutation_guard
      BEFORE UPDATE OF rules, rules_profile, scoring_method, komi, handicap
      ON public.games
      FOR EACH ROW
      EXECUTE FUNCTION public.guard_game_rules_identity_mutation();
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.guard_japanese_scoring_state_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  proposal_inputs_changed BOOLEAN;
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM 1 FROM public.games WHERE id = OLD.game_id;
    IF FOUND AND (
      OLD.finalized_at IS NOT NULL
      OR OLD.black_confirmed_revision IS NOT NULL
      OR OLD.white_confirmed_revision IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Confirmed Japanese scoring state is immutable.'
        USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.finalized_at IS NOT NULL AND NEW IS DISTINCT FROM OLD THEN
    RAISE EXCEPTION 'Finalized Japanese scoring state is immutable.'
      USING ERRCODE = '23514';
  END IF;
  proposal_inputs_changed := (
    NEW.game_id IS DISTINCT FROM OLD.game_id
    OR NEW.board_hash IS DISTINCT FROM OLD.board_hash
    OR NEW.stopped_move_number IS DISTINCT FROM OLD.stopped_move_number
    OR NEW.revision IS DISTINCT FROM OLD.revision
    OR NEW.rules IS DISTINCT FROM OLD.rules
    OR NEW.rules_profile IS DISTINCT FROM OLD.rules_profile
    OR NEW.scoring_method IS DISTINCT FROM OLD.scoring_method
    OR NEW.komi IS DISTINCT FROM OLD.komi
    OR NEW.handicap IS DISTINCT FROM OLD.handicap
    OR NEW.captured_white_by_black_at_stop
      IS DISTINCT FROM OLD.captured_white_by_black_at_stop
    OR NEW.captured_black_by_white_at_stop
      IS DISTINCT FROM OLD.captured_black_by_white_at_stop
  );
  IF (
    OLD.black_confirmed_revision IS NOT NULL
    OR OLD.white_confirmed_revision IS NOT NULL
  ) AND (
    proposal_inputs_changed
    OR NEW.proposal_hash IS DISTINCT FROM OLD.proposal_hash
  ) THEN
    RAISE EXCEPTION 'Clear confirmations before changing a Japanese scoring proposal.'
      USING ERRCODE = '23514';
  END IF;
  IF proposal_inputs_changed
    AND NEW.proposal_hash IS NOT DISTINCT FROM OLD.proposal_hash
  THEN
    RAISE EXCEPTION 'Japanese proposal inputs require a new canonical digest.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.guard_japanese_scoring_evidence_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  target_game_id UUID;
  state_row RECORD;
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.game_id IS DISTINCT FROM OLD.game_id
    OR NEW.revision IS DISTINCT FROM OLD.revision
    OR NEW.proposal_hash IS DISTINCT FROM OLD.proposal_hash
  ) THEN
    RAISE EXCEPTION 'Japanese scoring evidence identity is immutable.'
      USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'DELETE' THEN
    target_game_id := OLD.game_id;
  ELSE
    target_game_id := NEW.game_id;
  END IF;

  SELECT finalized_at, black_confirmed_revision, white_confirmed_revision
    INTO state_row
    FROM public.game_japanese_scoring_state
   WHERE game_id = target_game_id
   FOR UPDATE;
  IF FOUND AND (
    state_row.finalized_at IS NOT NULL
    OR state_row.black_confirmed_revision IS NOT NULL
    OR state_row.white_confirmed_revision IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Confirmed Japanese scoring evidence is immutable.'
      USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION public.guard_japanese_scoring_state_mutation() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_japanese_scoring_evidence_mutation() FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.enforce_matchmaking_rules_profile(),
      public.guard_game_rules_identity_mutation(),
      public.guard_game_scoring_resume_event_mutation(),
      public.validate_game_scoring_resume_event_insert(),
      public.validate_game_scoring_resume_event_commit(),
      public.guard_japanese_scoring_state_mutation(),
      public.guard_japanese_scoring_evidence_mutation() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.enforce_matchmaking_rules_profile(),
      public.guard_game_rules_identity_mutation(),
      public.guard_game_scoring_resume_event_mutation(),
      public.validate_game_scoring_resume_event_insert(),
      public.validate_game_scoring_resume_event_commit(),
      public.guard_japanese_scoring_state_mutation(),
      public.guard_japanese_scoring_evidence_mutation() FROM authenticated;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
     WHERE tgname = 'game_scoring_resume_events_insert_guard'
       AND tgrelid = 'public.game_scoring_resume_events'::regclass
       AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER game_scoring_resume_events_insert_guard
      BEFORE INSERT ON public.game_scoring_resume_events
      FOR EACH ROW
      EXECUTE FUNCTION public.validate_game_scoring_resume_event_insert();
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
     WHERE tgname = 'game_scoring_resume_events_commit_guard'
       AND tgrelid = 'public.game_scoring_resume_events'::regclass
       AND NOT tgisinternal
  ) THEN
    CREATE CONSTRAINT TRIGGER game_scoring_resume_events_commit_guard
      AFTER INSERT ON public.game_scoring_resume_events
      DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW
      EXECUTE FUNCTION public.validate_game_scoring_resume_event_commit();
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
     WHERE tgname = 'game_scoring_resume_events_immutable_guard'
       AND tgrelid = 'public.game_scoring_resume_events'::regclass
       AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER game_scoring_resume_events_immutable_guard
      BEFORE UPDATE OR DELETE ON public.game_scoring_resume_events
      FOR EACH ROW
      EXECUTE FUNCTION public.guard_game_scoring_resume_event_mutation();
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
     WHERE tgname = 'game_scoring_resume_events_truncate_guard'
       AND tgrelid = 'public.game_scoring_resume_events'::regclass
       AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER game_scoring_resume_events_truncate_guard
      BEFORE TRUNCATE ON public.game_scoring_resume_events
      FOR EACH STATEMENT
      EXECUTE FUNCTION public.guard_game_scoring_resume_event_mutation();
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
     WHERE tgname = 'game_japanese_scoring_state_mutation_guard'
       AND tgrelid = 'public.game_japanese_scoring_state'::regclass
       AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER game_japanese_scoring_state_mutation_guard
      BEFORE UPDATE OR DELETE ON public.game_japanese_scoring_state
      FOR EACH ROW
      EXECUTE FUNCTION public.guard_japanese_scoring_state_mutation();
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
     WHERE tgname = 'game_japanese_dead_stones_mutation_guard'
       AND tgrelid = 'public.game_japanese_dead_stones'::regclass
       AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER game_japanese_dead_stones_mutation_guard
      BEFORE INSERT OR UPDATE OR DELETE ON public.game_japanese_dead_stones
      FOR EACH ROW
      EXECUTE FUNCTION public.guard_japanese_scoring_evidence_mutation();
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
     WHERE tgname = 'game_japanese_neutral_seeds_mutation_guard'
       AND tgrelid = 'public.game_japanese_neutral_region_seeds'::regclass
       AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER game_japanese_neutral_seeds_mutation_guard
      BEFORE INSERT OR UPDATE OR DELETE ON public.game_japanese_neutral_region_seeds
      FOR EACH ROW
      EXECUTE FUNCTION public.guard_japanese_scoring_evidence_mutation();
  END IF;
END
$$;

UPDATE games
   SET to_move = NULL,
       finish_reason = COALESCE(
         finish_reason,
         CASE
           WHEN result LIKE '%+R' THEN 'resignation'
           WHEN result LIKE '%+T' THEN 'timeout'
           ELSE 'legacy_score'
         END
       )
 WHERE status = 'finished';

UPDATE games g
   SET consecutive_passes = CASE
     WHEN EXISTS (
       SELECT 1
         FROM moves m
        WHERE m.game_id = g.id
          AND m.move_number = (
            SELECT MAX(last_move.move_number)
              FROM moves last_move
             WHERE last_move.game_id = g.id
          )
          AND m.is_pass
     ) THEN 1
     ELSE 0
   END
 WHERE g.status = 'active'
   AND g.phase = 'play';

CREATE INDEX IF NOT EXISTS idx_games_status ON games(status);
CREATE INDEX IF NOT EXISTS idx_games_board_size ON games(board_size);
CREATE INDEX IF NOT EXISTS idx_moves_game_id ON moves(game_id);
CREATE INDEX IF NOT EXISTS idx_player_stats_player_key ON player_stats(player_key);
CREATE INDEX IF NOT EXISTS idx_player_stats_board_size ON player_stats(board_size);
DROP INDEX IF EXISTS idx_matchmaking_waiting;
CREATE INDEX IF NOT EXISTS idx_matchmaking_waiting
  ON matchmaking_queue(board_size, time_control, created_at)
  WHERE status = 'waiting';
CREATE INDEX IF NOT EXISTS idx_matchmaking_waiting_pool_updated_at
  ON matchmaking_queue(board_size, time_control, rules_profile, updated_at, player_key)
  WHERE status = 'waiting';
CREATE INDEX IF NOT EXISTS idx_matchmaking_game_id ON matchmaking_queue(game_id);
CREATE INDEX IF NOT EXISTS idx_games_active_board
  ON games(board_size)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_games_started_at ON games(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_player_stats_board_rating
  ON player_stats(board_size, rating DESC, games DESC);
CREATE INDEX IF NOT EXISTS idx_player_rating_history_player_board_time
  ON player_rating_history(player_key, board_size, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_player_rating_history_board_player_time
  ON player_rating_history(board_size, player_key, recorded_at, id)
  INCLUDE (game_id, rating_before, rating_after, result);
CREATE INDEX IF NOT EXISTS idx_player_rating_history_game_id
  ON player_rating_history(game_id);
CREATE INDEX IF NOT EXISTS idx_games_black_player_finished
  ON games(black_player_key, finished_at DESC)
  WHERE status = 'finished';
CREATE INDEX IF NOT EXISTS idx_games_white_player_finished
  ON games(white_player_key, finished_at DESC)
  WHERE status = 'finished';
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_guest_sessions_expires_at ON guest_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_auth_rate_limits_updated_at ON auth_rate_limits(updated_at);
CREATE INDEX IF NOT EXISTS idx_game_messages_game_id_id ON game_messages(game_id, id);
CREATE INDEX IF NOT EXISTS idx_player_blocks_blocked_blocker
  ON player_blocks(blocked_key, blocker_key);
CREATE INDEX IF NOT EXISTS idx_player_blocks_guest_retention
  ON player_blocks(created_at, blocker_key, blocked_key)
  WHERE blocker_key LIKE 'guest:%' OR blocked_key LIKE 'guest:%';
CREATE INDEX IF NOT EXISTS idx_player_reports_reported_created
  ON player_reports(reported_key, created_at DESC, game_id, reporter_key);
CREATE INDEX IF NOT EXISTS idx_game_dead_stones_game_id ON game_dead_stones(game_id);
CREATE INDEX IF NOT EXISTS idx_game_japanese_dead_stones_game_id
  ON game_japanese_dead_stones(game_id);
CREATE INDEX IF NOT EXISTS idx_game_japanese_neutral_region_seeds_game_id
  ON game_japanese_neutral_region_seeds(game_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'games_last_resume_check'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_last_resume_check CHECK (
        (
          last_resume_claim IS NULL AND last_resume_by IS NULL
          AND last_resume_x IS NULL AND last_resume_y IS NULL
        )
        OR
        (
          last_resume_claim IS NOT NULL AND last_resume_claim IN ('dead', 'alive')
          AND last_resume_by IS NOT NULL AND last_resume_by IN ('black', 'white')
          AND last_resume_x IS NOT NULL AND last_resume_x BETWEEN 0 AND 18
          AND last_resume_y IS NOT NULL AND last_resume_y BETWEEN 0 AND 18
        )
        OR
        (
          last_resume_claim IS NOT NULL AND last_resume_claim = 'deadline'
          AND last_resume_by IS NULL
          AND last_resume_x IS NULL AND last_resume_y IS NULL
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'games_rules_profile_check'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_rules_profile_check
      CHECK (rules_profile IN ('legacy-immediate-area', 'chinese-2002-gostone-v1'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'games_phase_check'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_phase_check CHECK (phase IN ('play', 'scoring'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'games_to_move_check'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_to_move_check CHECK (to_move IN ('black', 'white'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'games_consecutive_passes_check'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_consecutive_passes_check CHECK (consecutive_passes BETWEEN 0 AND 2);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'games_scoring_revision_check'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_scoring_revision_check CHECK (scoring_revision >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'games_scoring_method_check'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_scoring_method_check CHECK (scoring_method = 'area');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'games_handicap_check'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_handicap_check CHECK (handicap = 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'games_rules_check'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_rules_check CHECK (rules = 'chinese');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'games_finish_reason_check'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_finish_reason_check
      CHECK (finish_reason IN ('score', 'resignation', 'timeout', 'legacy_score'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'games_distinct_players_check'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_distinct_players_check
      CHECK (black_player_key <> white_player_key);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'games_winner_participant_check'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_winner_participant_check
      CHECK (
        winner_key IS NULL
        OR winner_key = black_player_key
        OR winner_key = white_player_key
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'matchmaking_game_state_check'
  ) THEN
    ALTER TABLE matchmaking_queue
      ADD CONSTRAINT matchmaking_game_state_check
      CHECK (
        (status = 'waiting' AND game_id IS NULL)
        OR
        (status = 'matched' AND game_id IS NOT NULL)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'matchmaking_queue_rules_profile_compatibility_check'
  ) THEN
    ALTER TABLE matchmaking_queue
      ADD CONSTRAINT matchmaking_queue_rules_profile_compatibility_check CHECK (
        rules_profile IN (
          'legacy-immediate-area',
          'chinese-2002-gostone-v1'
        )
      );
  END IF;

  -- Add exact rules-tuple bindings only after the idempotent column upgrades
  -- and data backfills above have completed. Older local prototypes may have
  -- created these tables before the tuple columns existed.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'games_rules_identity_unique'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_rules_identity_unique
      UNIQUE (id, rules, rules_profile, scoring_method, komi, handicap);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'games_supported_rules_tuple_check'
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_supported_rules_tuple_check CHECK (
        (
          rules = 'chinese'
          AND rules_profile = 'legacy-immediate-area'
          AND scoring_method = 'area'
          AND komi IN (6.5, 7.5)
          AND handicap = 0
        )
        OR
        (
          rules = 'chinese'
          AND rules_profile = 'chinese-2002-gostone-v1'
          AND scoring_method = 'area'
          AND komi = 7.5
          AND handicap = 0
        )
        OR
        (
          rules = 'japanese'
          AND rules_profile = 'japanese-1989-gostone-v1'
          AND scoring_method = 'territory'
          AND komi = 6.5
          AND handicap = 0
        )
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'game_scoring_state_game_rules_fk'
  ) THEN
    ALTER TABLE game_scoring_state
      ADD CONSTRAINT game_scoring_state_game_rules_fk
      FOREIGN KEY (game_id, rules, rules_profile, scoring_method, komi, handicap)
      REFERENCES games (id, rules, rules_profile, scoring_method, komi, handicap)
      ON DELETE CASCADE
      NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'game_japanese_scoring_game_rules_fk'
  ) THEN
    ALTER TABLE game_japanese_scoring_state
      ADD CONSTRAINT game_japanese_scoring_game_rules_fk
      FOREIGN KEY (game_id, rules, rules_profile, scoring_method, komi, handicap)
      REFERENCES games (id, rules, rules_profile, scoring_method, komi, handicap)
      ON DELETE CASCADE
      NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'game_scoring_resume_events_game_rules_fk'
       AND conrelid = 'public.game_scoring_resume_events'::regclass
  ) THEN
    ALTER TABLE game_scoring_resume_events
      ADD CONSTRAINT game_scoring_resume_events_game_rules_fk
      FOREIGN KEY (game_id, rules, rules_profile, scoring_method, komi, handicap)
      REFERENCES games (id, rules, rules_profile, scoring_method, komi, handicap)
      ON DELETE CASCADE
      NOT VALID;
  END IF;
END
$$;

-- Fail safely if an existing row cannot be interpreted by an exact versioned
-- tuple. The older narrow Chinese constraints remain in place, so the
-- Japanese branch is documentation until a separate activation migration.
ALTER TABLE games
  VALIDATE CONSTRAINT games_supported_rules_tuple_check;
ALTER TABLE game_scoring_state
  VALIDATE CONSTRAINT game_scoring_state_game_rules_fk;
ALTER TABLE game_japanese_scoring_state
  VALIDATE CONSTRAINT game_japanese_scoring_game_rules_fk;
ALTER TABLE game_scoring_resume_events
  VALIDATE CONSTRAINT game_scoring_resume_events_game_rules_fk;

ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE oauth_registration_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE mobile_oauth_handoffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE games ENABLE ROW LEVEL SECURITY;
ALTER TABLE moves ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_share_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_rating_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE matchmaking_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE guest_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE friend_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE friend_game_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_scoring_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_dead_stones ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_scoring_resume_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_japanese_scoring_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_japanese_dead_stones ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_japanese_neutral_region_seeds ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON game_scoring_resume_events FROM PUBLIC;
REVOKE ALL ON player_blocks FROM PUBLIC;
REVOKE ALL ON player_reports FROM PUBLIC;
REVOKE ALL ON auth_identities FROM PUBLIC;
REVOKE ALL ON oauth_registration_intents FROM PUBLIC;
REVOKE ALL ON mobile_oauth_handoffs FROM PUBLIC;
REVOKE ALL ON friendships, friend_messages, friend_game_invites FROM PUBLIC;
REVOKE ALL ON SEQUENCE friend_messages_id_seq FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON schema_migrations, users, auth_identities, oauth_registration_intents, mobile_oauth_handoffs, games, moves, game_share_links, player_stats, player_rating_history,
      matchmaking_queue, user_sessions, guest_sessions, auth_rate_limits, game_messages,
      friendships, friend_messages, friend_game_invites,
      player_blocks, player_reports,
      game_scoring_state, game_dead_stones, game_scoring_resume_events,
      game_japanese_scoring_state,
      game_japanese_dead_stones, game_japanese_neutral_region_seeds FROM anon;
    REVOKE ALL ON SEQUENCE friend_messages_id_seq FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON schema_migrations, users, auth_identities, oauth_registration_intents, mobile_oauth_handoffs, games, moves, game_share_links, player_stats, player_rating_history,
      matchmaking_queue, user_sessions, guest_sessions, auth_rate_limits, game_messages,
      friendships, friend_messages, friend_game_invites,
      player_blocks, player_reports,
      game_scoring_state, game_dead_stones, game_scoring_resume_events,
      game_japanese_scoring_state,
      game_japanese_dead_stones, game_japanese_neutral_region_seeds FROM authenticated;
    REVOKE ALL ON SEQUENCE friend_messages_id_seq FROM authenticated;
  END IF;
END
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE ON auth_identities TO gostone_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON oauth_registration_intents TO gostone_app;
    GRANT SELECT, INSERT, DELETE ON mobile_oauth_handoffs TO gostone_app;
    GRANT SELECT, INSERT, UPDATE, DELETE
      ON friendships, friend_messages, friend_game_invites TO gostone_app;
    GRANT USAGE, SELECT ON SEQUENCE friend_messages_id_seq TO gostone_app;

    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'friendships'
         AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON friendships
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'friend_messages'
         AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON friend_messages
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'friend_game_invites'
         AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON friend_game_invites
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'auth_identities'
         AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON auth_identities
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'oauth_registration_intents'
         AND policyname = 'gostone_app_oauth_registration_access'
    ) THEN
      CREATE POLICY gostone_app_oauth_registration_access ON oauth_registration_intents
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'mobile_oauth_handoffs'
         AND policyname = 'gostone_app_mobile_oauth_access'
    ) THEN
      CREATE POLICY gostone_app_mobile_oauth_access ON mobile_oauth_handoffs
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END
$$;

-- Bound direct pooled reads as well as transactional mutations without
-- changing other roles or databases in the PostgreSQL cluster.
DO $gostone_statement_timeout$
BEGIN
  IF current_user <> session_user THEN
    RAISE EXCEPTION 'GoStone migrations require the authenticated database role.';
  END IF;

  EXECUTE pg_catalog.format(
    'ALTER ROLE %I IN DATABASE %I SET statement_timeout = %L',
    current_user,
    current_database(),
    '8s'
  );

  IF NOT EXISTS (
    SELECT 1
      FROM pg_catalog.pg_db_role_setting AS setting
      JOIN pg_catalog.pg_database AS database ON database.oid = setting.setdatabase
      JOIN pg_catalog.pg_roles AS role ON role.oid = setting.setrole
     WHERE database.datname = current_database()
       AND role.rolname = current_user
       AND 'statement_timeout=8s' = ANY(setting.setconfig)
  ) THEN
    RAISE EXCEPTION 'The GoStone database statement timeout could not be verified.';
  END IF;
END
$gostone_statement_timeout$;

CREATE TABLE IF NOT EXISTS game_analysis_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  game_version INT NOT NULL CHECK (game_version > 0),
  requested_by_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  input JSONB NOT NULL CHECK (jsonb_typeof(input) = 'object'),
  result JSONB CHECK (result IS NULL OR jsonb_typeof(result) = 'object'),
  attempts INT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  error_code TEXT,
  error_message TEXT,
  worker_id TEXT,
  lease_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT game_analysis_jobs_game_version_unique UNIQUE (game_id, game_version),
  CONSTRAINT game_analysis_jobs_result_shape_check CHECK (
    (status = 'completed' AND result IS NOT NULL AND completed_at IS NOT NULL AND error_code IS NULL)
    OR (status <> 'completed' AND result IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_game_analysis_jobs_claim
  ON game_analysis_jobs(status, created_at, id)
  WHERE status IN ('queued', 'running');
CREATE INDEX IF NOT EXISTS idx_game_analysis_jobs_game
  ON game_analysis_jobs(game_id, game_version DESC);

ALTER TABLE game_analysis_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON game_analysis_jobs FROM PUBLIC;

DO $gostone_analysis_access$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON game_analysis_jobs FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON game_analysis_jobs FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON game_analysis_jobs TO gostone_app;
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'game_analysis_jobs'
         AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON game_analysis_jobs
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END
$gostone_analysis_access$;

CREATE TABLE IF NOT EXISTS katago_workers (
  worker_id TEXT PRIMARY KEY,
  capabilities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  engine_version TEXT NOT NULL,
  model_name TEXT NOT NULL,
  ready BOOLEAN NOT NULL DEFAULT false,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (cardinality(capabilities) > 0)
);

CREATE TABLE IF NOT EXISTS game_bots (
  game_id UUID PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  bot_player_key TEXT UNIQUE NOT NULL CHECK (bot_player_key LIKE 'bot:%'),
  display_name TEXT NOT NULL CHECK (
    char_length(display_name) BETWEEN 2 AND 40
    AND display_name = BTRIM(display_name)
  ),
  color TEXT NOT NULL CHECK (color IN ('black', 'white')),
  target_rating INT NOT NULL CHECK (target_rating BETWEEN 100 AND 3000),
  visits_per_turn INT NOT NULL CHECK (visits_per_turn BETWEEN 1 AND 2000),
  candidate_limit INT NOT NULL CHECK (candidate_limit BETWEEN 1 AND 12),
  temperature DOUBLE PRECISION NOT NULL CHECK (temperature BETWEEN 0.05 AND 3),
  scheduled_game_version INT NOT NULL DEFAULT -1 CHECK (scheduled_game_version >= -1),
  next_move_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  worker_id TEXT,
  lease_expires_at TIMESTAMPTZ,
  failure_count INT NOT NULL DEFAULT 0 CHECK (failure_count BETWEEN 0 AND 1000),
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_katago_workers_ready
  ON katago_workers(last_seen_at DESC)
  WHERE ready;
CREATE INDEX IF NOT EXISTS idx_game_bots_claim
  ON game_bots(next_move_at, game_id)
  WHERE lease_expires_at IS NULL;

ALTER TABLE katago_workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_bots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON katago_workers, game_bots FROM PUBLIC;

DO $gostone_bot_access$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON katago_workers, game_bots FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON katago_workers, game_bots FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON katago_workers, game_bots TO gostone_app;
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'katago_workers'
         AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON katago_workers
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'game_bots'
         AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON game_bots
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END
$gostone_bot_access$;
CREATE TABLE IF NOT EXISTS puzzles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL CHECK (kind IN ('daily', 'practice')),
  daily_date DATE,
  board_size INT NOT NULL CHECK (board_size IN (9, 13, 19)),
  to_play TEXT NOT NULL CHECK (to_play IN ('black', 'white')),
  position_moves JSONB NOT NULL CHECK (jsonb_typeof(position_moves) = 'array'),
  board JSONB NOT NULL CHECK (jsonb_typeof(board) = 'array'),
  solution_move TEXT NOT NULL CHECK (char_length(solution_move) BETWEEN 2 AND 4),
  solution_x INT NOT NULL,
  solution_y INT NOT NULL,
  alternatives JSONB NOT NULL CHECK (jsonb_typeof(alternatives) = 'array'),
  difficulty TEXT NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  explanation JSONB NOT NULL CHECK (
    jsonb_typeof(explanation) = 'object'
    AND explanation ? 'en'
    AND explanation ? 'de'
  ),
  engine_version TEXT NOT NULL,
  model_name TEXT NOT NULL,
  visits INT NOT NULL CHECK (visits BETWEEN 0 AND 10000),
  source_game_id UUID REFERENCES games(id) ON DELETE SET NULL,
  source_move_number INT CHECK (source_move_number IS NULL OR source_move_number >= 0),
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT puzzles_daily_shape_check CHECK (
    (kind = 'daily' AND daily_date IS NOT NULL)
    OR (kind = 'practice' AND daily_date IS NULL)
  ),
  CONSTRAINT puzzles_solution_bounds_check CHECK (
    solution_x >= 0 AND solution_x < board_size
    AND solution_y >= 0 AND solution_y < board_size
  )
);

CREATE TABLE IF NOT EXISTS puzzle_generation_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL CHECK (kind IN ('daily', 'practice')),
  target_date DATE,
  board_size INT NOT NULL CHECK (board_size IN (9, 13, 19)),
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  attempts INT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  puzzle_id UUID REFERENCES puzzles(id) ON DELETE SET NULL,
  worker_id TEXT,
  lease_expires_at TIMESTAMPTZ,
  error_code TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT puzzle_generation_jobs_target_shape_check CHECK (
    (kind = 'daily' AND target_date IS NOT NULL)
    OR (kind = 'practice' AND target_date IS NULL)
  ),
  CONSTRAINT puzzle_generation_jobs_result_shape_check CHECK (
    (status = 'completed' AND puzzle_id IS NOT NULL AND completed_at IS NOT NULL)
    OR (status <> 'completed' AND puzzle_id IS NULL)
  )
);

CREATE TABLE IF NOT EXISTS puzzle_attempts (
  puzzle_id UUID NOT NULL REFERENCES puzzles(id) ON DELETE CASCADE,
  player_key TEXT NOT NULL CHECK (
    char_length(player_key) BETWEEN 6 AND 128
    AND (player_key LIKE 'guest:%' OR player_key LIKE 'user:%')
  ),
  attempt_count INT NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 1000),
  solved BOOLEAN NOT NULL DEFAULT false,
  first_attempt_correct BOOLEAN,
  selected_x INT,
  selected_y INT,
  last_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  solved_at TIMESTAMPTZ,
  PRIMARY KEY (puzzle_id, player_key),
  CONSTRAINT puzzle_attempts_selection_shape_check CHECK (
    (attempt_count = 0 AND selected_x IS NULL AND selected_y IS NULL)
    OR (attempt_count > 0 AND selected_x IS NOT NULL AND selected_y IS NOT NULL)
  ),
  CONSTRAINT puzzle_attempts_solved_shape_check CHECK (
    (solved AND solved_at IS NOT NULL)
    OR (NOT solved AND solved_at IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_puzzles_daily_date
  ON puzzles(daily_date)
  WHERE kind = 'daily';
CREATE INDEX IF NOT EXISTS idx_puzzles_practice_published
  ON puzzles(published_at DESC, id)
  WHERE kind = 'practice';
CREATE UNIQUE INDEX IF NOT EXISTS idx_puzzle_jobs_daily_target
  ON puzzle_generation_jobs(target_date)
  WHERE kind = 'daily';
CREATE INDEX IF NOT EXISTS idx_puzzle_generation_jobs_claim
  ON puzzle_generation_jobs(status, created_at, id)
  WHERE status IN ('queued', 'running');
CREATE INDEX IF NOT EXISTS idx_puzzle_attempts_player
  ON puzzle_attempts(player_key, last_attempt_at DESC);

ALTER TABLE puzzles ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzzle_generation_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzzle_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzzles, puzzle_generation_jobs, puzzle_attempts FROM PUBLIC;

DO $gostone_puzzle_access$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON puzzles, puzzle_generation_jobs, puzzle_attempts FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON puzzles, puzzle_generation_jobs, puzzle_attempts FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE
      ON puzzles, puzzle_generation_jobs, puzzle_attempts TO gostone_app;
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'puzzles'
         AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON puzzles
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'puzzle_generation_jobs'
         AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON puzzle_generation_jobs
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'puzzle_attempts'
         AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON puzzle_attempts
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END
$gostone_puzzle_access$;

ALTER TABLE puzzles
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS rank_kyu INT,
  ADD COLUMN IF NOT EXISTS collection_order INT,
  ADD COLUMN IF NOT EXISTS variation JSONB;

ALTER TABLE puzzles
  DROP CONSTRAINT IF EXISTS puzzles_category_shape_check;
ALTER TABLE puzzles
  ADD CONSTRAINT puzzles_category_shape_check CHECK (
    (category IS NULL AND rank_kyu IS NULL AND collection_order IS NULL AND variation IS NULL)
    OR (
      kind = 'practice'
      AND category IN ('life_and_death', 'tesuji', 'capturing_race', 'endgame')
      AND rank_kyu BETWEEN 1 AND 30
      AND collection_order BETWEEN 1 AND 10
      AND jsonb_typeof(variation) = 'object'
      AND variation ? 'version'
      AND variation ? 'mainLine'
      AND variation ? 'refutations'
    )
  );

ALTER TABLE puzzle_generation_jobs
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS rank_kyu INT,
  ADD COLUMN IF NOT EXISTS collection_order INT;

ALTER TABLE puzzle_generation_jobs
  DROP CONSTRAINT IF EXISTS puzzle_generation_jobs_category_shape_check;
ALTER TABLE puzzle_generation_jobs
  ADD CONSTRAINT puzzle_generation_jobs_category_shape_check CHECK (
    (category IS NULL AND rank_kyu IS NULL AND collection_order IS NULL)
    OR (
      kind = 'practice'
      AND target_date IS NULL
      AND category IN ('life_and_death', 'tesuji', 'capturing_race', 'endgame')
      AND rank_kyu BETWEEN 1 AND 30
      AND collection_order BETWEEN 1 AND 10
    )
  );

ALTER TABLE puzzle_attempts
  ADD COLUMN IF NOT EXISTS variation_progress JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS variation_revision INT NOT NULL DEFAULT 0;

ALTER TABLE puzzle_attempts
  DROP CONSTRAINT IF EXISTS puzzle_attempts_variation_progress_check;
ALTER TABLE puzzle_attempts
  ADD CONSTRAINT puzzle_attempts_variation_progress_check CHECK (
    jsonb_typeof(variation_progress) = 'array'
    AND jsonb_array_length(variation_progress) <= 12
    AND variation_revision BETWEEN 0 AND 1000
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_puzzles_category_order
  ON puzzles(category, collection_order)
  WHERE kind = 'practice' AND category IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_puzzle_jobs_category_order
  ON puzzle_generation_jobs(category, collection_order)
  WHERE kind = 'practice' AND category IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_puzzles_category_catalog
  ON puzzles(category, collection_order, id)
  WHERE kind = 'practice' AND category IS NOT NULL;

-- The former practice inventory was generated from four rotated templates.
-- Remove only that generated catalog so the worker can recreate it from the
-- 40 licensed, distinct source positions. Daily puzzles and player games stay intact.
DELETE FROM puzzle_attempts
 WHERE puzzle_id IN (
   SELECT id FROM puzzles WHERE kind = 'practice' AND category IS NOT NULL
 );

DELETE FROM puzzle_generation_jobs
 WHERE kind = 'practice' AND category IS NOT NULL;

DELETE FROM puzzles
 WHERE kind = 'practice' AND category IS NOT NULL;

-- Close the deployment race in which an older worker can recreate a 9x9
-- template job between the catalog reset and the new worker rollout.
DELETE FROM puzzle_attempts
 WHERE puzzle_id IN (
   SELECT id FROM puzzles WHERE kind = 'practice' AND category IS NOT NULL
 );

DELETE FROM puzzle_generation_jobs
 WHERE kind = 'practice' AND category IS NOT NULL;

DELETE FROM puzzles
 WHERE kind = 'practice' AND category IS NOT NULL;

ALTER TABLE puzzles
  DROP CONSTRAINT IF EXISTS puzzles_category_shape_check;
ALTER TABLE puzzles
  ADD CONSTRAINT puzzles_category_shape_check CHECK (
    (category IS NULL AND rank_kyu IS NULL AND collection_order IS NULL AND variation IS NULL)
    OR (
      kind = 'practice'
      AND board_size = 13
      AND category IN ('life_and_death', 'tesuji', 'capturing_race', 'endgame')
      AND rank_kyu BETWEEN 1 AND 30
      AND collection_order BETWEEN 1 AND 10
      AND jsonb_typeof(variation) = 'object'
      AND variation ? 'version'
      AND variation ? 'mainLine'
      AND variation ? 'refutations'
    )
  );

ALTER TABLE puzzle_generation_jobs
  DROP CONSTRAINT IF EXISTS puzzle_generation_jobs_category_shape_check;
ALTER TABLE puzzle_generation_jobs
  ADD CONSTRAINT puzzle_generation_jobs_category_shape_check CHECK (
    (category IS NULL AND rank_kyu IS NULL AND collection_order IS NULL)
    OR (
      kind = 'practice'
      AND target_date IS NULL
      AND board_size = 13
      AND category IN ('life_and_death', 'tesuji', 'capturing_race', 'endgame')
      AND rank_kyu BETWEEN 1 AND 30
      AND collection_order BETWEEN 1 AND 10
    )
  );
-- Rating-only migration parity.
-- Activate one global Glicko-2 state per registered account. Existing
-- per-board fixed-update rows remain readable and are labeled honestly.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE player_rating_history
  ADD COLUMN IF NOT EXISTS rating_algorithm_version TEXT;

UPDATE player_rating_history
   SET rating_algorithm_version = 'fixed-elo-legacy-v1'
 WHERE rating_algorithm_version IS NULL;

ALTER TABLE player_rating_history
  ALTER COLUMN rating_algorithm_version SET DEFAULT 'fixed-elo-legacy-v1',
  ALTER COLUMN rating_algorithm_version SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'player_rating_history_algorithm_check'
       AND conrelid = 'public.player_rating_history'::regclass
  ) THEN
    ALTER TABLE player_rating_history
      ADD CONSTRAINT player_rating_history_algorithm_check
      CHECK (rating_algorithm_version = 'fixed-elo-legacy-v1');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS player_glicko2_ratings (
  player_key TEXT PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE,
  rating NUMERIC(12,6) NOT NULL,
  rating_deviation NUMERIC(12,6) NOT NULL,
  volatility NUMERIC(12,9) NOT NULL,
  rated_game_count INT NOT NULL DEFAULT 0,
  is_provisional BOOLEAN GENERATED ALWAYS AS (rated_game_count < 10) STORED,
  algorithm_version TEXT NOT NULL,
  last_rating_period_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  CONSTRAINT player_glicko2_ratings_user_fk FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT player_glicko2_ratings_player_key_check CHECK (
    player_key = 'user:' || user_id::text
  ),
  CONSTRAINT player_glicko2_ratings_rating_check CHECK (
    rating BETWEEN -10000 AND 10000
  ),
  CONSTRAINT player_glicko2_ratings_deviation_check CHECK (
    rating_deviation > 0 AND rating_deviation <= 10000
  ),
  CONSTRAINT player_glicko2_ratings_volatility_check CHECK (
    volatility > 0 AND volatility <= 10
  ),
  CONSTRAINT player_glicko2_ratings_game_count_check CHECK (rated_game_count >= 0),
  CONSTRAINT player_glicko2_ratings_algorithm_check CHECK (
    algorithm_version = 'glicko2-v1-tau-0.5'
  ),
  CONSTRAINT player_glicko2_ratings_time_check CHECK (
    updated_at >= created_at AND last_rating_period_at >= created_at
  )
);

-- A legacy account can have three incompatible current per-board ratings.
-- Select its most recently updated row exactly; never average or select the
-- highest. Ties prefer more games, then the smaller board. All legacy rows
-- remain untouched in player_stats and player_rating_history.
INSERT INTO player_glicko2_ratings
  (player_key,user_id,rating,rating_deviation,volatility,rated_game_count,
   algorithm_version,last_rating_period_at)
SELECT 'user:' || account.id::text,
       account.id,
       COALESCE(legacy.rating, 1200),
       350,
       0.06,
       0,
       'glicko2-v1-tau-0.5',
       statement_timestamp()
  FROM users AS account
  LEFT JOIN LATERAL (
    SELECT stats.rating
      FROM player_stats AS stats
     WHERE stats.player_key = 'user:' || account.id::text
     ORDER BY stats.updated_at DESC NULLS LAST,
              stats.games DESC,
              stats.board_size ASC
     LIMIT 1
  ) AS legacy ON TRUE
ON CONFLICT (player_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS game_glicko2_rating_events (
  game_id UUID NOT NULL,
  player_key TEXT NOT NULL,
  opponent_key TEXT NOT NULL,
  opponent_kind TEXT NOT NULL CHECK (
    opponent_kind IN ('registered_human', 'calibrated_bot')
  ),
  opponent_profile_version TEXT,
  player_color TEXT NOT NULL CHECK (player_color IN ('black', 'white')),
  outcome_kind TEXT NOT NULL CHECK (
    outcome_kind IN ('win', 'loss', 'draw', 'no_result')
  ),
  score NUMERIC(2,1),
  finish_reason TEXT NOT NULL,
  game_result TEXT NOT NULL CHECK (LENGTH(game_result) BETWEEN 1 AND 40),
  game_finished_at TIMESTAMPTZ NOT NULL,
  opponent_rating NUMERIC(12,6) NOT NULL,
  opponent_rating_deviation NUMERIC(12,6) NOT NULL,
  rating_before NUMERIC(12,6) NOT NULL,
  rating_after NUMERIC(12,6) NOT NULL,
  rating_deviation_before NUMERIC(12,6) NOT NULL,
  rating_deviation_after NUMERIC(12,6) NOT NULL,
  volatility_before NUMERIC(12,9) NOT NULL,
  volatility_after NUMERIC(12,9) NOT NULL,
  rated_game_count_before INT NOT NULL,
  rated_game_count_after INT NOT NULL,
  last_rating_period_at_before TIMESTAMPTZ NOT NULL,
  last_rating_period_at_after TIMESTAMPTZ NOT NULL,
  algorithm_version TEXT NOT NULL,
  rating_period_at TIMESTAMPTZ NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (game_id, player_key),
  CONSTRAINT game_glicko2_rating_events_game_fk FOREIGN KEY (game_id)
    REFERENCES games(id) ON DELETE RESTRICT,
  CONSTRAINT game_glicko2_rating_events_player_fk FOREIGN KEY (player_key)
    REFERENCES player_glicko2_ratings(player_key) ON DELETE RESTRICT,
  CONSTRAINT game_glicko2_rating_events_distinct_players_check CHECK (
    player_key <> opponent_key
  ),
  CONSTRAINT game_glicko2_rating_events_opponent_check CHECK (COALESCE((
    (
      opponent_kind = 'registered_human'
      AND opponent_key LIKE 'user:%'
      AND opponent_profile_version IS NULL
    )
    OR
    (
      opponent_kind = 'calibrated_bot'
      AND opponent_key LIKE 'bot:%'
      AND LENGTH(opponent_profile_version) BETWEEN 1 AND 120
    )
  ), FALSE)),
  CONSTRAINT game_glicko2_rating_events_outcome_check CHECK (COALESCE((
    (
      outcome_kind = 'no_result'
      AND score IS NULL
      AND rating_after = rating_before
      AND rating_deviation_after = rating_deviation_before
      AND volatility_after = volatility_before
      AND rated_game_count_after = rated_game_count_before
      AND last_rating_period_at_after = last_rating_period_at_before
    )
    OR
    (
      outcome_kind IN ('win', 'loss', 'draw')
      AND score = CASE outcome_kind WHEN 'win' THEN 1 WHEN 'loss' THEN 0 ELSE 0.5 END
      AND rated_game_count_after = rated_game_count_before + 1
      AND last_rating_period_at_after = rating_period_at
    )
  ), FALSE)),
  CONSTRAINT game_glicko2_rating_events_bounds_check CHECK (
    opponent_rating BETWEEN -10000 AND 10000
    AND rating_before BETWEEN -10000 AND 10000
    AND rating_after BETWEEN -10000 AND 10000
    AND opponent_rating_deviation > 0 AND opponent_rating_deviation <= 10000
    AND rating_deviation_before > 0 AND rating_deviation_before <= 10000
    AND rating_deviation_after > 0 AND rating_deviation_after <= 10000
    AND volatility_before > 0 AND volatility_before <= 10
    AND volatility_after > 0 AND volatility_after <= 10
    AND rated_game_count_before >= 0 AND rated_game_count_after >= 0
  ),
  CONSTRAINT game_glicko2_rating_events_algorithm_check CHECK (
    algorithm_version = 'glicko2-v1-tau-0.5'
  ),
  CONSTRAINT game_glicko2_rating_events_time_check CHECK (
    processed_at >= rating_period_at
  )
);

CREATE INDEX IF NOT EXISTS idx_game_glicko2_events_player_period
  ON game_glicko2_rating_events(player_key, rating_period_at DESC, game_id);

CREATE OR REPLACE FUNCTION public.guard_glicko2_rating_event_mutation()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM 1 FROM public.games WHERE id = OLD.game_id;
    IF NOT FOUND THEN RETURN OLD; END IF;
  END IF;
  RAISE EXCEPTION 'Glicko-2 game rating evidence is append-only.' USING ERRCODE = '23514';
END
$$;

CREATE OR REPLACE FUNCTION public.validate_glicko2_rating_event_insert()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE game_row RECORD; player_state RECORD; opponent_state RECORD; expected_color TEXT; expected_outcome TEXT;
BEGIN
  SELECT * INTO game_row FROM public.games WHERE id = NEW.game_id FOR UPDATE;
  IF NOT FOUND OR game_row.status <> 'finished' OR game_row.finished_at IS NULL
    OR game_row.finish_reason IS NULL OR game_row.result IS NULL
    OR game_row.black_player_key = game_row.white_player_key
    OR NEW.player_key NOT IN (game_row.black_player_key, game_row.white_player_key)
    OR NEW.opponent_key IS DISTINCT FROM (CASE NEW.player_key
         WHEN game_row.black_player_key THEN game_row.white_player_key
         ELSE game_row.black_player_key END)
    OR NEW.opponent_kind <> 'registered_human'
    OR NEW.opponent_profile_version IS NOT NULL
    OR NEW.game_finished_at IS DISTINCT FROM game_row.finished_at
    OR NEW.finish_reason IS DISTINCT FROM game_row.finish_reason
    OR NEW.game_result IS DISTINCT FROM game_row.result
  THEN RAISE EXCEPTION 'Rating evidence requires one exact registered-human terminal game.' USING ERRCODE = '23514';
  END IF;
  expected_color := CASE NEW.player_key WHEN game_row.black_player_key THEN 'black' ELSE 'white' END;
  expected_outcome := CASE
    WHEN game_row.winner_key IS NULL
      AND game_row.finish_reason IN ('score', 'legacy_score') THEN 'draw'
    WHEN game_row.winner_key = NEW.player_key THEN 'win'
    WHEN game_row.winner_key IN (game_row.black_player_key, game_row.white_player_key) THEN 'loss'
    ELSE NULL END;
  IF expected_outcome IS NULL OR NEW.player_color IS DISTINCT FROM expected_color
    OR NEW.outcome_kind IS DISTINCT FROM expected_outcome
  THEN RAISE EXCEPTION 'Rating outcome contradicts the terminal game.' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO player_state FROM public.player_glicko2_ratings
   WHERE player_key = NEW.player_key FOR UPDATE;
  SELECT * INTO opponent_state FROM public.player_glicko2_ratings
   WHERE player_key = NEW.opponent_key;
  IF player_state.player_key IS NULL OR opponent_state.player_key IS NULL
    OR player_state.algorithm_version <> NEW.algorithm_version
    OR player_state.rating IS DISTINCT FROM NEW.rating_before
    OR player_state.rating_deviation IS DISTINCT FROM NEW.rating_deviation_before
    OR player_state.volatility IS DISTINCT FROM NEW.volatility_before
    OR player_state.rated_game_count IS DISTINCT FROM NEW.rated_game_count_before
    OR player_state.last_rating_period_at IS DISTINCT FROM NEW.last_rating_period_at_before
    OR opponent_state.rating IS DISTINCT FROM NEW.opponent_rating
    OR opponent_state.rating_deviation IS DISTINCT FROM NEW.opponent_rating_deviation
  THEN RAISE EXCEPTION 'Rating evidence must begin at the locked global states.' USING ERRCODE = '23514';
  END IF;
  NEW.processed_at := statement_timestamp();
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.validate_glicko2_rating_event_commit()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE event_count INT; companion RECORD; player_state RECORD;
BEGIN
  SELECT COUNT(*) INTO event_count FROM public.game_glicko2_rating_events
   WHERE game_id = NEW.game_id;
  SELECT * INTO companion FROM public.game_glicko2_rating_events
   WHERE game_id = NEW.game_id AND player_key = NEW.opponent_key;
  SELECT * INTO player_state FROM public.player_glicko2_ratings
   WHERE player_key = NEW.player_key;
  IF event_count <> 2 OR companion.game_id IS NULL OR player_state.player_key IS NULL
    OR companion.opponent_key IS DISTINCT FROM NEW.player_key
    OR companion.opponent_kind IS DISTINCT FROM NEW.opponent_kind
    OR companion.algorithm_version IS DISTINCT FROM NEW.algorithm_version
    OR companion.rating_period_at IS DISTINCT FROM NEW.rating_period_at
    OR companion.game_finished_at IS DISTINCT FROM NEW.game_finished_at
    OR companion.finish_reason IS DISTINCT FROM NEW.finish_reason
    OR companion.game_result IS DISTINCT FROM NEW.game_result
    OR companion.outcome_kind IS DISTINCT FROM (CASE NEW.outcome_kind
         WHEN 'win' THEN 'loss' WHEN 'loss' THEN 'win' ELSE NEW.outcome_kind END)
    OR companion.opponent_rating IS DISTINCT FROM NEW.rating_before
    OR companion.opponent_rating_deviation IS DISTINCT FROM NEW.rating_deviation_before
    OR NEW.opponent_rating IS DISTINCT FROM companion.rating_before
    OR NEW.opponent_rating_deviation IS DISTINCT FROM companion.rating_deviation_before
    OR player_state.rating IS DISTINCT FROM NEW.rating_after
    OR player_state.rating_deviation IS DISTINCT FROM NEW.rating_deviation_after
    OR player_state.volatility IS DISTINCT FROM NEW.volatility_after
    OR player_state.rated_game_count IS DISTINCT FROM NEW.rated_game_count_after
    OR player_state.last_rating_period_at IS DISTINCT FROM NEW.last_rating_period_at_after
    OR player_state.algorithm_version IS DISTINCT FROM NEW.algorithm_version
  THEN RAISE EXCEPTION 'Glicko-2 evidence requires one complete paired state transition.' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;

REVOKE ALL ON FUNCTION public.guard_glicko2_rating_event_mutation() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_glicko2_rating_event_insert() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_glicko2_rating_event_commit() FROM PUBLIC;

DROP TRIGGER IF EXISTS game_glicko2_rating_events_insert_guard ON game_glicko2_rating_events;
DROP TRIGGER IF EXISTS game_glicko2_rating_events_commit_guard ON game_glicko2_rating_events;
DROP TRIGGER IF EXISTS game_glicko2_rating_events_immutable_guard ON game_glicko2_rating_events;
DROP TRIGGER IF EXISTS game_glicko2_rating_events_truncate_guard ON game_glicko2_rating_events;
CREATE TRIGGER game_glicko2_rating_events_insert_guard
  BEFORE INSERT ON game_glicko2_rating_events FOR EACH ROW
  EXECUTE FUNCTION public.validate_glicko2_rating_event_insert();
CREATE CONSTRAINT TRIGGER game_glicko2_rating_events_commit_guard
  AFTER INSERT ON game_glicko2_rating_events DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.validate_glicko2_rating_event_commit();
CREATE TRIGGER game_glicko2_rating_events_immutable_guard
  BEFORE UPDATE OR DELETE ON game_glicko2_rating_events FOR EACH ROW
  EXECUTE FUNCTION public.guard_glicko2_rating_event_mutation();
CREATE TRIGGER game_glicko2_rating_events_truncate_guard
  BEFORE TRUNCATE ON game_glicko2_rating_events FOR EACH STATEMENT
  EXECUTE FUNCTION public.guard_glicko2_rating_event_mutation();

ALTER TABLE player_glicko2_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_glicko2_rating_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON player_glicko2_ratings FROM PUBLIC;
REVOKE ALL ON game_glicko2_rating_events FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT,INSERT,UPDATE ON player_glicko2_ratings TO gostone_app;
    GRANT SELECT,INSERT ON game_glicko2_rating_events TO gostone_app;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public'
      AND tablename='player_glicko2_ratings' AND policyname='gostone_app_server_access') THEN
      CREATE POLICY gostone_app_server_access ON player_glicko2_ratings
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public'
      AND tablename='game_glicko2_rating_events' AND policyname='gostone_app_server_read') THEN
      CREATE POLICY gostone_app_server_read ON game_glicko2_rating_events
        FOR SELECT TO gostone_app USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public'
      AND tablename='game_glicko2_rating_events' AND policyname='gostone_app_server_insert') THEN
      CREATE POLICY gostone_app_server_insert ON game_glicko2_rating_events
        FOR INSERT TO gostone_app WITH CHECK (true);
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON player_glicko2_ratings, game_glicko2_rating_events FROM anon;
    REVOKE ALL ON FUNCTION public.guard_glicko2_rating_event_mutation(),
      public.validate_glicko2_rating_event_insert(),
      public.validate_glicko2_rating_event_commit() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON player_glicko2_ratings, game_glicko2_rating_events FROM authenticated;
    REVOKE ALL ON FUNCTION public.guard_glicko2_rating_event_mutation(),
      public.validate_glicko2_rating_event_insert(),
      public.validate_glicko2_rating_event_commit() FROM authenticated;
  END IF;
END
$$;
-- Persist player-controlled rating presentation separately from immutable
-- starting-rating evidence, then snapshot authoritative adaptive-match state.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS player_rating_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  player_key TEXT GENERATED ALWAYS AS ('user:' || user_id::text) STORED UNIQUE,
  display_preference TEXT NOT NULL DEFAULT 'both' CHECK (
    display_preference IN ('rank-primary', 'rating-primary', 'both')
  ),
  bot_match_preference TEXT NOT NULL DEFAULT 'never' CHECK (
    bot_match_preference IN ('never', 'calibrated-rated-after-wait')
  ),
  handicap_preference TEXT NOT NULL DEFAULT 'even-only' CHECK (
    handicap_preference IN ('even-only', 'verified-handicap-ok')
  ),
  preference_revision INT NOT NULL DEFAULT 1 CHECK (preference_revision > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  CHECK (updated_at >= created_at)
);

CREATE TABLE IF NOT EXISTS player_initial_rating_claims (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
  estimate TEXT NOT NULL CHECK (
    estimate IN ('unspecified', 'new', 'beginner', 'intermediate', 'experienced', 'known')
  ),
  known_rank TEXT,
  applied_initial_rating NUMERIC(12,6) NOT NULL CHECK (
    applied_initial_rating BETWEEN -10000 AND 10000
  ),
  applied_initial_deviation NUMERIC(12,6) NOT NULL CHECK (
    applied_initial_deviation = 350
  ),
  policy_version TEXT NOT NULL CHECK (policy_version = 'starting-strength-v1'),
  applied_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  CHECK (
    (estimate = 'known' AND known_rank ~ '^(?:([1-9]|[12][0-9]|30)k|[1-9]d)$')
    OR (estimate <> 'known' AND known_rank IS NULL)
  )
);

-- Existing accounts were migrated from legacy state in migration 026. Do not
-- invent an onboarding claim for them and never silently opt them into bots.
INSERT INTO player_rating_preferences (user_id)
SELECT id FROM users
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.guard_initial_rating_claim_mutation()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM 1 FROM public.users WHERE id = OLD.user_id;
    IF NOT FOUND THEN RETURN OLD; END IF;
  END IF;
  RAISE EXCEPTION 'Initial rating claims are append-only.' USING ERRCODE = '23514';
END
$$;

CREATE OR REPLACE FUNCTION public.validate_initial_rating_claim_insert()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE rating_state RECORD;
BEGIN
  SELECT * INTO rating_state FROM public.player_glicko2_ratings
   WHERE user_id = NEW.user_id FOR UPDATE;
  IF rating_state.user_id IS NULL
    OR rating_state.rated_game_count <> 0
    OR EXISTS (
      SELECT 1 FROM public.game_glicko2_rating_events
       WHERE player_key = rating_state.player_key
    )
    OR rating_state.rating IS DISTINCT FROM NEW.applied_initial_rating
    OR rating_state.rating_deviation IS DISTINCT FROM NEW.applied_initial_deviation
    OR rating_state.created_at > NEW.applied_at
  THEN
    RAISE EXCEPTION 'Initial rating claim must match a new unrated global state.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.guard_rating_preference_update()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.player_key IS DISTINCT FROM OLD.player_key
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
    OR NEW.preference_revision <> OLD.preference_revision + 1
    OR NEW.updated_at <= OLD.updated_at
  THEN
    RAISE EXCEPTION 'Rating preference updates require one monotonic revision.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS player_rating_preferences_update_guard ON player_rating_preferences;
CREATE TRIGGER player_rating_preferences_update_guard
  BEFORE UPDATE ON player_rating_preferences FOR EACH ROW
  EXECUTE FUNCTION public.guard_rating_preference_update();

DROP TRIGGER IF EXISTS player_initial_rating_claims_insert_guard ON player_initial_rating_claims;
DROP TRIGGER IF EXISTS player_initial_rating_claims_immutable_guard ON player_initial_rating_claims;
DROP TRIGGER IF EXISTS player_initial_rating_claims_truncate_guard ON player_initial_rating_claims;
CREATE TRIGGER player_initial_rating_claims_insert_guard
  BEFORE INSERT ON player_initial_rating_claims FOR EACH ROW
  EXECUTE FUNCTION public.validate_initial_rating_claim_insert();
CREATE TRIGGER player_initial_rating_claims_immutable_guard
  BEFORE UPDATE OR DELETE ON player_initial_rating_claims FOR EACH ROW
  EXECUTE FUNCTION public.guard_initial_rating_claim_mutation();
CREATE TRIGGER player_initial_rating_claims_truncate_guard
  BEFORE TRUNCATE ON player_initial_rating_claims FOR EACH STATEMENT
  EXECUTE FUNCTION public.guard_initial_rating_claim_mutation();

ALTER TABLE matchmaking_queue
  ADD COLUMN IF NOT EXISTS matchmaking_policy_version TEXT,
  ADD COLUMN IF NOT EXISTS match_pool TEXT,
  ADD COLUMN IF NOT EXISTS rules_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS rules_version_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS scoring_method_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS komi_snapshot NUMERIC(4,1),
  ADD COLUMN IF NOT EXISTS handicap_snapshot INT,
  ADD COLUMN IF NOT EXISTS rating_snapshot NUMERIC(12,6),
  ADD COLUMN IF NOT EXISTS rating_deviation_snapshot NUMERIC(12,6),
  ADD COLUMN IF NOT EXISTS rating_algorithm_version TEXT,
  ADD COLUMN IF NOT EXISTS rating_state_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS preference_revision INT,
  ADD COLUMN IF NOT EXISTS display_preference_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS bot_match_preference TEXT,
  ADD COLUMN IF NOT EXISTS reliable_latency_ms INT,
  ADD COLUMN IF NOT EXISTS latency_evidence_version TEXT,
  ADD COLUMN IF NOT EXISTS latency_observed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS abandonment_risk TEXT,
  ADD COLUMN IF NOT EXISTS abandonment_policy_version TEXT,
  ADD COLUMN IF NOT EXISTS abandonment_evaluated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS handicap_preference TEXT,
  ADD COLUMN IF NOT EXISTS bot_fallback_not_before TIMESTAMPTZ;

-- Rows that predate the adaptive contract may drain as legacy rows. New joins
-- are written with the complete v1 tuple by application code.
UPDATE matchmaking_queue
   SET match_pool = CASE
         WHEN EXISTS (
           SELECT 1 FROM users account
            WHERE matchmaking_queue.player_key = 'user:' || account.id::text
         ) THEN 'registered-rated'
         ELSE 'guest-unrated'
       END,
       bot_match_preference = 'never',
       abandonment_risk = 'normal',
       handicap_preference = 'even-only'
 WHERE match_pool IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'matchmaking_queue_adaptive_state_check'
       AND conrelid = 'public.matchmaking_queue'::regclass
  ) THEN
    ALTER TABLE matchmaking_queue ADD CONSTRAINT matchmaking_queue_adaptive_state_check CHECK (
      matchmaking_policy_version IS NULL
      OR COALESCE((
        matchmaking_policy_version = 'adaptive-global-glicko-match-v1'
        AND rules_snapshot = 'chinese'
        AND LENGTH(rules_version_snapshot) BETWEEN 1 AND 120
        AND scoring_method_snapshot = 'area'
        AND komi_snapshot IS NOT NULL
        AND handicap_snapshot >= 0
        AND preference_revision > 0
        AND bot_match_preference IN (
          'never', 'calibrated-rated-after-wait'
        )
        AND abandonment_risk IN ('normal', 'elevated', 'restricted')
        AND abandonment_policy_version = 'abandonment-risk-v1'
        AND abandonment_evaluated_at IS NOT NULL
        AND handicap_preference IN ('even-only', 'verified-handicap-ok')
        AND (
          (match_pool = 'registered-rated'
           AND player_key LIKE 'user:%'
           AND display_preference_snapshot IN ('rank-primary','rating-primary','both')
           AND rating_snapshot BETWEEN -10000 AND 10000
           AND rating_deviation_snapshot > 0 AND rating_deviation_snapshot <= 10000
           AND rating_algorithm_version = 'glicko2-v1-tau-0.5'
           AND rating_state_updated_at IS NOT NULL)
          OR
          (match_pool = 'guest-unrated'
           AND player_key LIKE 'guest:%'
           AND rating_snapshot IS NULL
           AND rating_deviation_snapshot IS NULL
           AND display_preference_snapshot IS NULL
           AND rating_algorithm_version IS NULL
           AND rating_state_updated_at IS NULL
           AND bot_match_preference = 'never')
        )
        AND (
          (reliable_latency_ms IS NULL AND latency_evidence_version IS NULL
           AND latency_observed_at IS NULL)
          OR
          (reliable_latency_ms BETWEEN 0 AND 2000
           AND latency_evidence_version = 'server-rtt-v1'
           AND latency_observed_at IS NOT NULL)
        )
      ), FALSE)
    );
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_matchmaking_adaptive_waiting
  ON matchmaking_queue(
    matchmaking_policy_version, match_pool, board_size, time_control,
    rules_profile, created_at, player_key
  )
  INCLUDE (
    rating_snapshot, rating_deviation_snapshot, reliable_latency_ms,
    abandonment_risk, handicap_preference, bot_match_preference
  )
  WHERE status = 'waiting';

ALTER TABLE player_rating_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_initial_rating_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON player_rating_preferences, player_initial_rating_claims FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_initial_rating_claim_mutation(),
  public.validate_initial_rating_claim_insert(),
  public.guard_rating_preference_update() FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE ON player_rating_preferences TO gostone_app;
    GRANT SELECT, INSERT ON player_initial_rating_claims TO gostone_app;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public'
       AND tablename = 'player_rating_preferences'
       AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON player_rating_preferences
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public'
       AND tablename = 'player_initial_rating_claims'
       AND policyname = 'gostone_app_server_access'
    ) THEN
      CREATE POLICY gostone_app_server_access ON player_initial_rating_claims
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON player_rating_preferences, player_initial_rating_claims FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON player_rating_preferences, player_initial_rating_claims FROM authenticated;
  END IF;
END
$$;
-- Calibrated bots are rating opponents only through immutable accepted
-- profiles, append-only activation, exact per-game binding, and execution logs.
-- No profile or activation is seeded: production remains fail-closed until
-- genuine calibration evidence is independently accepted.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS calibrated_bot_profiles (
  profile_id TEXT PRIMARY KEY CHECK (profile_id ~ '^bot:[a-z0-9][a-z0-9-]{1,62}:v[1-9][0-9]*$'),
  profile_contract_version TEXT NOT NULL CHECK (profile_contract_version = 'calibrated-bot-profile-v1'),
  profile_fingerprint TEXT NOT NULL UNIQUE CHECK (profile_fingerprint ~ '^sha256:[0-9a-f]{64}$'),
  transparent_name TEXT NOT NULL CHECK (LENGTH(transparent_name) BETWEEN 1 AND 160),
  engine_family TEXT NOT NULL CHECK (LENGTH(engine_family) BETWEEN 1 AND 160),
  engine_version TEXT NOT NULL CHECK (LENGTH(engine_version) BETWEEN 1 AND 160),
  model_version TEXT NOT NULL CHECK (LENGTH(model_version) BETWEEN 1 AND 160),
  config_version TEXT NOT NULL CHECK (LENGTH(config_version) BETWEEN 1 AND 160),
  fixed_rating NUMERIC(12,6) NOT NULL CHECK (fixed_rating BETWEEN -10000 AND 10000),
  fixed_rating_deviation NUMERIC(12,6) NOT NULL CHECK (fixed_rating_deviation > 0 AND fixed_rating_deviation <= 350),
  handicap_mode TEXT NOT NULL CHECK (handicap_mode IN ('even', 'verified-handicap')),
  acceptance_policy_version TEXT NOT NULL CHECK (acceptance_policy_version = 'bot-calibration-acceptance-v1'),
  source_revision TEXT NOT NULL CHECK (source_revision ~ '^[0-9a-f]{40}$'),
  dataset_digest TEXT NOT NULL CHECK (dataset_digest ~ '^sha256:[0-9a-f]{64}$'),
  runner_digest TEXT NOT NULL CHECK (runner_digest ~ '^sha256:[0-9a-f]{64}$'),
  reproduction_command TEXT NOT NULL CHECK (LENGTH(reproduction_command) BETWEEN 1 AND 1000),
  calibration_games INT NOT NULL CHECK (calibration_games >= 500),
  holdout_games INT NOT NULL CHECK (holdout_games >= 100 AND holdout_games <= calibration_games),
  distinct_registered_humans INT NOT NULL CHECK (distinct_registered_humans >= 100 AND distinct_registered_humans <= calibration_games),
  estimated_rating NUMERIC(12,6) NOT NULL,
  standard_error NUMERIC(12,6) NOT NULL CHECK (standard_error > 0 AND standard_error <= 75),
  unresolved_audit_findings INT NOT NULL CHECK (unresolved_audit_findings = 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  CHECK (ABS(fixed_rating - estimated_rating) <= 100),
  CHECK (fixed_rating_deviation >= standard_error),
  UNIQUE (profile_id, profile_fingerprint)
);

CREATE TABLE IF NOT EXISTS calibrated_bot_profile_configurations (
  profile_id TEXT NOT NULL REFERENCES calibrated_bot_profiles(profile_id) ON DELETE RESTRICT,
  configuration_key TEXT NOT NULL CHECK (configuration_key ~ '^[0-9a-f]{64}$'),
  board_size INT NOT NULL CHECK (board_size IN (9,13,19)),
  time_control TEXT NOT NULL CHECK (time_control IN ('blitz','rapid','classic')),
  rules_profile TEXT NOT NULL,
  rules_version TEXT NOT NULL,
  komi NUMERIC(4,1) NOT NULL,
  handicap INT NOT NULL CHECK (handicap >= 0),
  calibration_games INT NOT NULL CHECK (calibration_games >= 50),
  PRIMARY KEY (profile_id, configuration_key),
  UNIQUE (profile_id,board_size,time_control,rules_profile,rules_version,komi,handicap)
);

CREATE TABLE IF NOT EXISTS calibrated_bot_profile_activation_events (
  activation_id BIGSERIAL PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES calibrated_bot_profiles(profile_id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('activate','deactivate')),
  reason TEXT NOT NULL CHECK (LENGTH(reason) BETWEEN 1 AND 500),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp()
);

ALTER TABLE game_bots
  ADD COLUMN IF NOT EXISTS rating_mode TEXT NOT NULL DEFAULT 'unrated' CHECK (
    rating_mode IN ('unrated','calibrated-v1')
  );

CREATE TABLE IF NOT EXISTS game_calibrated_bot_bindings (
  game_id UUID PRIMARY KEY REFERENCES games(id) ON DELETE RESTRICT,
  bot_player_key TEXT NOT NULL,
  bot_color TEXT NOT NULL CHECK (bot_color IN ('black','white')),
  human_player_key TEXT NOT NULL CHECK (human_player_key LIKE 'user:%'),
  profile_id TEXT NOT NULL,
  activation_id BIGINT NOT NULL REFERENCES calibrated_bot_profile_activation_events(activation_id) ON DELETE RESTRICT,
  binding_version TEXT NOT NULL CHECK (binding_version = 'bot-opponent-binding-v1'),
  profile_contract_version TEXT NOT NULL,
  profile_fingerprint TEXT NOT NULL,
  engine_family TEXT NOT NULL,
  engine_version TEXT NOT NULL,
  model_version TEXT NOT NULL,
  config_version TEXT NOT NULL,
  opponent_rating NUMERIC(12,6) NOT NULL,
  opponent_rating_deviation NUMERIC(12,6) NOT NULL,
  configuration_key TEXT NOT NULL,
  credit_mode TEXT NOT NULL CHECK (credit_mode = 'fixed-versioned-profile'),
  rating_credit_policy_version TEXT NOT NULL CHECK (rating_credit_policy_version = 'calibrated-bot-rating-credit-v1'),
  bound_game_version INT NOT NULL CHECK (bound_game_version = 0),
  bound_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (game_id,bot_player_key),
  FOREIGN KEY (profile_id,profile_fingerprint)
    REFERENCES calibrated_bot_profiles(profile_id,profile_fingerprint) ON DELETE RESTRICT,
  FOREIGN KEY (profile_id,configuration_key)
    REFERENCES calibrated_bot_profile_configurations(profile_id,configuration_key) ON DELETE RESTRICT,
  CHECK (bot_player_key LIKE 'bot:%' AND bot_player_key <> human_player_key)
);

CREATE TABLE IF NOT EXISTS game_calibrated_bot_actions (
  game_id UUID NOT NULL REFERENCES game_calibrated_bot_bindings(game_id) ON DELETE RESTRICT,
  action_sequence INT NOT NULL CHECK (action_sequence > 0),
  request_identity TEXT NOT NULL CHECK (LENGTH(request_identity) BETWEEN 1 AND 200),
  action_kind TEXT NOT NULL CHECK (action_kind IN ('move','pass','resign')),
  move_number INT CHECK (move_number IS NULL OR move_number > 0),
  x INT CHECK (x IS NULL OR x BETWEEN 0 AND 18),
  y INT CHECK (y IS NULL OR y BETWEEN 0 AND 18),
  profile_id TEXT NOT NULL,
  profile_fingerprint TEXT NOT NULL,
  engine_version TEXT NOT NULL,
  model_version TEXT NOT NULL,
  config_version TEXT NOT NULL,
  worker_id TEXT NOT NULL CHECK (LENGTH(worker_id) BETWEEN 1 AND 160),
  completed_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (game_id,action_sequence),
  UNIQUE (game_id,request_identity),
  CHECK (
    (action_kind = 'move' AND move_number IS NOT NULL AND x IS NOT NULL AND y IS NOT NULL)
    OR (action_kind IN ('pass','resign') AND x IS NULL AND y IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_calibrated_bot_action_move_once
  ON game_calibrated_bot_actions(game_id,move_number)
  WHERE action_kind IN ('move','pass');
CREATE UNIQUE INDEX IF NOT EXISTS idx_calibrated_bot_action_resign_once
  ON game_calibrated_bot_actions(game_id)
  WHERE action_kind = 'resign';

ALTER TABLE game_glicko2_rating_events
  ADD COLUMN IF NOT EXISTS opponent_profile_id TEXT,
  ADD COLUMN IF NOT EXISTS opponent_profile_fingerprint TEXT,
  ADD COLUMN IF NOT EXISTS opponent_binding_version TEXT,
  ADD COLUMN IF NOT EXISTS opponent_configuration_key TEXT,
  ADD COLUMN IF NOT EXISTS opponent_credit_mode TEXT;

ALTER TABLE game_glicko2_rating_events
  DROP CONSTRAINT IF EXISTS game_glicko2_rating_events_opponent_check;
ALTER TABLE game_glicko2_rating_events
  ADD CONSTRAINT game_glicko2_rating_events_opponent_check CHECK (COALESCE((
    (opponent_kind = 'registered_human' AND opponent_key LIKE 'user:%'
      AND opponent_profile_version IS NULL AND opponent_profile_id IS NULL
      AND opponent_profile_fingerprint IS NULL AND opponent_binding_version IS NULL
      AND opponent_configuration_key IS NULL AND opponent_credit_mode IS NULL)
    OR
    (opponent_kind = 'calibrated_bot' AND opponent_key LIKE 'bot:%'
      AND opponent_profile_version IS NOT NULL AND opponent_profile_id IS NOT NULL
      AND opponent_profile_fingerprint ~ '^sha256:[0-9a-f]{64}$'
      AND opponent_binding_version = 'bot-opponent-binding-v1'
      AND opponent_configuration_key ~ '^[0-9a-f]{64}$'
      AND opponent_credit_mode = 'fixed-versioned-profile')
  ), FALSE));

CREATE OR REPLACE FUNCTION public.guard_calibrated_bot_evidence_mutation()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  RAISE EXCEPTION 'Calibrated bot evidence is append-only.' USING ERRCODE = '23514';
END
$$;

CREATE OR REPLACE FUNCTION public.validate_calibrated_bot_activation()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE previous_action TEXT; profile_row RECORD; configuration_total INT;
BEGIN
  SELECT * INTO profile_row FROM public.calibrated_bot_profiles
   WHERE profile_id = NEW.profile_id FOR UPDATE;
  SELECT action INTO previous_action FROM public.calibrated_bot_profile_activation_events
   WHERE profile_id = NEW.profile_id ORDER BY activation_id DESC LIMIT 1 FOR UPDATE;
  SELECT COALESCE(SUM(calibration_games),0) INTO configuration_total
    FROM public.calibrated_bot_profile_configurations WHERE profile_id = NEW.profile_id;
  IF profile_row.profile_id IS NULL OR configuration_total <> profile_row.calibration_games
    OR (NEW.action = 'activate' AND previous_action = 'activate')
    OR (NEW.action = 'deactivate' AND previous_action IS DISTINCT FROM 'activate')
  THEN RAISE EXCEPTION 'Bot activation requires complete accepted calibration and monotonic state.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.validate_calibrated_bot_binding()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE game_row RECORD; bot_row RECORD; queue_row RECORD; profile_row RECORD; config_row RECORD; activation_row RECORD;
BEGIN
  SELECT * INTO game_row FROM public.games WHERE id = NEW.game_id FOR UPDATE;
  SELECT * INTO bot_row FROM public.game_bots WHERE game_id = NEW.game_id FOR UPDATE;
  SELECT * INTO profile_row FROM public.calibrated_bot_profiles WHERE profile_id = NEW.profile_id;
  SELECT * INTO config_row FROM public.calibrated_bot_profile_configurations
   WHERE profile_id = NEW.profile_id AND configuration_key = NEW.configuration_key;
  SELECT * INTO queue_row FROM public.matchmaking_queue
   WHERE player_key = NEW.human_player_key AND game_id = NEW.game_id AND status = 'matched';
  SELECT * INTO activation_row FROM public.calibrated_bot_profile_activation_events
   WHERE activation_id = NEW.activation_id AND profile_id = NEW.profile_id;
  IF game_row.id IS NULL OR game_row.status <> 'active' OR game_row.version <> 0
    OR EXISTS (SELECT 1 FROM public.moves WHERE game_id = NEW.game_id)
    OR bot_row.bot_player_key IS DISTINCT FROM NEW.bot_player_key
    OR bot_row.color IS DISTINCT FROM NEW.bot_color OR bot_row.rating_mode <> 'calibrated-v1'
    OR NEW.human_player_key IS DISTINCT FROM (CASE NEW.bot_color
         WHEN 'black' THEN game_row.white_player_key ELSE game_row.black_player_key END)
    OR NEW.bot_player_key IS DISTINCT FROM (CASE NEW.bot_color
         WHEN 'black' THEN game_row.black_player_key ELSE game_row.white_player_key END)
    OR queue_row.player_key IS NULL OR queue_row.match_pool <> 'registered-rated'
    OR queue_row.bot_match_preference <> 'calibrated-rated-after-wait'
    OR queue_row.matchmaking_policy_version <> 'adaptive-global-glicko-match-v1'
    OR queue_row.board_size <> game_row.board_size
    OR queue_row.time_control <> game_row.time_control
    OR queue_row.rules_snapshot <> game_row.rules
    OR queue_row.rules_profile <> game_row.rules_profile
    OR queue_row.scoring_method_snapshot <> game_row.scoring_method
    OR queue_row.komi_snapshot <> game_row.komi
    OR queue_row.handicap_snapshot <> game_row.handicap
    OR profile_row.profile_id IS NULL OR activation_row.action <> 'activate'
    OR bot_row.target_rating IS DISTINCT FROM
       ROUND(profile_row.fixed_rating)::INT
    OR EXISTS (SELECT 1 FROM public.calibrated_bot_profile_activation_events later
                WHERE later.profile_id = NEW.profile_id AND later.activation_id > NEW.activation_id)
    OR profile_row.profile_contract_version IS DISTINCT FROM NEW.profile_contract_version
    OR profile_row.profile_fingerprint IS DISTINCT FROM NEW.profile_fingerprint
    OR profile_row.engine_family IS DISTINCT FROM NEW.engine_family
    OR profile_row.engine_version IS DISTINCT FROM NEW.engine_version
    OR profile_row.model_version IS DISTINCT FROM NEW.model_version
    OR profile_row.config_version IS DISTINCT FROM NEW.config_version
    OR profile_row.fixed_rating IS DISTINCT FROM NEW.opponent_rating
    OR profile_row.fixed_rating_deviation IS DISTINCT FROM NEW.opponent_rating_deviation
    OR config_row.profile_id IS NULL OR config_row.board_size <> game_row.board_size
    OR config_row.time_control <> game_row.time_control
    OR config_row.rules_profile <> game_row.rules_profile
    OR config_row.rules_version <> queue_row.rules_version_snapshot
    OR config_row.komi <> game_row.komi OR config_row.handicap <> game_row.handicap
  THEN RAISE EXCEPTION 'Rated bot binding does not match accepted profile, activation, game, and execution identity.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.validate_calibrated_bot_action_insert()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE binding_row RECORD; game_row RECORD;
BEGIN
  SELECT * INTO binding_row FROM public.game_calibrated_bot_bindings
   WHERE game_id = NEW.game_id FOR UPDATE;
  SELECT * INTO game_row FROM public.games WHERE id = NEW.game_id FOR UPDATE;
  IF binding_row.game_id IS NULL OR NEW.completed_at < binding_row.bound_at
    OR NEW.completed_at > statement_timestamp()
    OR NEW.profile_id IS DISTINCT FROM binding_row.profile_id
    OR NEW.profile_fingerprint IS DISTINCT FROM binding_row.profile_fingerprint
    OR NEW.engine_version IS DISTINCT FROM binding_row.engine_version
    OR NEW.model_version IS DISTINCT FROM binding_row.model_version
    OR NEW.config_version IS DISTINCT FROM binding_row.config_version
    OR (
      NEW.action_kind IN ('move','pass') AND NOT EXISTS (
        SELECT 1 FROM public.moves move
         WHERE move.game_id = NEW.game_id AND move.move_number = NEW.move_number
           AND move.color = binding_row.bot_color
           AND NEW.action_kind = CASE WHEN move.is_pass THEN 'pass' ELSE 'move' END
           AND NEW.x IS NOT DISTINCT FROM move.x AND NEW.y IS NOT DISTINCT FROM move.y
      )
    )
    OR (
      NEW.action_kind = 'resign' AND NOT (
        game_row.status = 'finished' AND game_row.finish_reason = 'resignation'
        AND game_row.winner_key = binding_row.human_player_key
      )
    )
  THEN RAISE EXCEPTION 'Calibrated bot action does not match its immutable binding and persisted game action.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.guard_bound_game_bot_identity()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.game_calibrated_bot_bindings binding WHERE binding.game_id = OLD.game_id)
    AND (NEW.bot_player_key IS DISTINCT FROM OLD.bot_player_key
      OR NEW.color IS DISTINCT FROM OLD.color
      OR NEW.rating_mode IS DISTINCT FROM OLD.rating_mode
      OR NEW.target_rating IS DISTINCT FROM OLD.target_rating
      OR NEW.visits_per_turn IS DISTINCT FROM OLD.visits_per_turn
      OR NEW.candidate_limit IS DISTINCT FROM OLD.candidate_limit
      OR NEW.temperature IS DISTINCT FROM OLD.temperature)
  THEN RAISE EXCEPTION 'A calibrated game cannot change its bound bot identity or rating mode.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS calibrated_bot_activation_insert_guard ON calibrated_bot_profile_activation_events;
CREATE TRIGGER calibrated_bot_activation_insert_guard BEFORE INSERT
  ON calibrated_bot_profile_activation_events FOR EACH ROW
  EXECUTE FUNCTION public.validate_calibrated_bot_activation();
DROP TRIGGER IF EXISTS calibrated_bot_binding_insert_guard ON game_calibrated_bot_bindings;
CREATE TRIGGER calibrated_bot_binding_insert_guard BEFORE INSERT
  ON game_calibrated_bot_bindings FOR EACH ROW
  EXECUTE FUNCTION public.validate_calibrated_bot_binding();
DROP TRIGGER IF EXISTS calibrated_bot_action_insert_guard ON game_calibrated_bot_actions;
CREATE TRIGGER calibrated_bot_action_insert_guard BEFORE INSERT
  ON game_calibrated_bot_actions FOR EACH ROW
  EXECUTE FUNCTION public.validate_calibrated_bot_action_insert();
DROP TRIGGER IF EXISTS bound_game_bot_identity_guard ON game_bots;
CREATE TRIGGER bound_game_bot_identity_guard BEFORE UPDATE ON game_bots
  FOR EACH ROW EXECUTE FUNCTION public.guard_bound_game_bot_identity();

DO $$
DECLARE relation_name TEXT;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY[
    'calibrated_bot_profiles','calibrated_bot_profile_configurations',
    'calibrated_bot_profile_activation_events','game_calibrated_bot_bindings',
    'game_calibrated_bot_actions'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS calibrated_bot_immutable_guard ON public.%I', relation_name);
    EXECUTE format('DROP TRIGGER IF EXISTS calibrated_bot_truncate_guard ON public.%I', relation_name);
    EXECUTE format('CREATE TRIGGER calibrated_bot_immutable_guard BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.guard_calibrated_bot_evidence_mutation()', relation_name);
    EXECUTE format('CREATE TRIGGER calibrated_bot_truncate_guard BEFORE TRUNCATE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION public.guard_calibrated_bot_evidence_mutation()', relation_name);
  END LOOP;
END
$$;

CREATE OR REPLACE FUNCTION public.validate_calibrated_bot_rating_event_insert()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE game_row RECORD; binding_row RECORD; player_state RECORD; expected_color TEXT; expected_outcome TEXT;
BEGIN
  SELECT * INTO game_row FROM public.games WHERE id = NEW.game_id FOR UPDATE;
  SELECT * INTO binding_row FROM public.game_calibrated_bot_bindings
   WHERE game_id = NEW.game_id FOR UPDATE;
  expected_color := CASE NEW.player_key WHEN game_row.black_player_key THEN 'black'
                    WHEN game_row.white_player_key THEN 'white' ELSE NULL END;
  expected_outcome := CASE
    WHEN game_row.winner_key IS NULL
      AND game_row.finish_reason IN ('score','legacy_score') THEN 'draw'
    WHEN game_row.winner_key = NEW.player_key THEN 'win'
    WHEN game_row.winner_key IN (game_row.black_player_key,game_row.white_player_key) THEN 'loss'
    ELSE NULL END;
  IF game_row.status <> 'finished' OR game_row.finished_at IS NULL
    OR binding_row.game_id IS NULL OR binding_row.human_player_key <> NEW.player_key
    OR binding_row.bot_player_key <> NEW.opponent_key
    OR NEW.player_color IS DISTINCT FROM expected_color
    OR NEW.outcome_kind IS DISTINCT FROM expected_outcome
    OR NEW.game_finished_at IS DISTINCT FROM game_row.finished_at
    OR NEW.finish_reason IS DISTINCT FROM game_row.finish_reason
    OR NEW.game_result IS DISTINCT FROM game_row.result
    OR NEW.opponent_profile_version IS DISTINCT FROM binding_row.profile_contract_version
    OR NEW.opponent_profile_id IS DISTINCT FROM binding_row.profile_id
    OR NEW.opponent_profile_fingerprint IS DISTINCT FROM binding_row.profile_fingerprint
    OR NEW.opponent_binding_version IS DISTINCT FROM binding_row.binding_version
    OR NEW.opponent_configuration_key IS DISTINCT FROM binding_row.configuration_key
    OR NEW.opponent_credit_mode IS DISTINCT FROM binding_row.credit_mode
    OR NEW.opponent_rating IS DISTINCT FROM binding_row.opponent_rating
    OR NEW.opponent_rating_deviation IS DISTINCT FROM binding_row.opponent_rating_deviation
    OR EXISTS (
      SELECT 1 FROM public.moves bot_move
       WHERE bot_move.game_id = NEW.game_id AND bot_move.color = binding_row.bot_color
         AND NOT EXISTS (
           SELECT 1 FROM public.game_calibrated_bot_actions action
            WHERE action.game_id = NEW.game_id AND action.move_number = bot_move.move_number
              AND action.action_kind = CASE WHEN bot_move.x IS NULL THEN 'pass' ELSE 'move' END
              AND action.x IS NOT DISTINCT FROM bot_move.x AND action.y IS NOT DISTINCT FROM bot_move.y
              AND action.profile_id = binding_row.profile_id
              AND action.profile_fingerprint = binding_row.profile_fingerprint
              AND action.engine_version = binding_row.engine_version
              AND action.model_version = binding_row.model_version
              AND action.config_version = binding_row.config_version
         )
    )
  THEN RAISE EXCEPTION 'Calibrated bot rating evidence contradicts the bound game execution.' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO player_state FROM public.player_glicko2_ratings
   WHERE player_key = NEW.player_key FOR UPDATE;
  IF player_state.player_key IS NULL OR player_state.algorithm_version <> NEW.algorithm_version
    OR player_state.rating IS DISTINCT FROM NEW.rating_before
    OR player_state.rating_deviation IS DISTINCT FROM NEW.rating_deviation_before
    OR player_state.volatility IS DISTINCT FROM NEW.volatility_before
    OR player_state.rated_game_count IS DISTINCT FROM NEW.rated_game_count_before
    OR player_state.last_rating_period_at IS DISTINCT FROM NEW.last_rating_period_at_before
  THEN RAISE EXCEPTION 'Bot rating evidence must begin at the locked human global state.' USING ERRCODE = '23514';
  END IF;
  NEW.processed_at := statement_timestamp();
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.validate_calibrated_bot_rating_event_commit()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE event_count INT; player_state RECORD;
BEGIN
  SELECT COUNT(*) INTO event_count FROM public.game_glicko2_rating_events
   WHERE game_id = NEW.game_id;
  SELECT * INTO player_state FROM public.player_glicko2_ratings
   WHERE player_key = NEW.player_key;
  IF event_count <> 1 OR player_state.player_key IS NULL
    OR player_state.rating IS DISTINCT FROM NEW.rating_after
    OR player_state.rating_deviation IS DISTINCT FROM NEW.rating_deviation_after
    OR player_state.volatility IS DISTINCT FROM NEW.volatility_after
    OR player_state.rated_game_count IS DISTINCT FROM NEW.rated_game_count_after
    OR player_state.last_rating_period_at IS DISTINCT FROM NEW.last_rating_period_at_after
    OR player_state.algorithm_version IS DISTINCT FROM NEW.algorithm_version
  THEN RAISE EXCEPTION 'Calibrated bot evidence requires one complete human state transition.' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;

DROP TRIGGER IF EXISTS game_glicko2_rating_events_insert_guard ON game_glicko2_rating_events;
DROP TRIGGER IF EXISTS game_glicko2_rating_events_commit_guard ON game_glicko2_rating_events;
CREATE TRIGGER game_glicko2_rating_events_insert_guard
  BEFORE INSERT ON game_glicko2_rating_events FOR EACH ROW
  WHEN (NEW.opponent_kind = 'registered_human')
  EXECUTE FUNCTION public.validate_glicko2_rating_event_insert();
CREATE CONSTRAINT TRIGGER game_glicko2_rating_events_commit_guard
  AFTER INSERT ON game_glicko2_rating_events DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.opponent_kind = 'registered_human')
  EXECUTE FUNCTION public.validate_glicko2_rating_event_commit();
CREATE TRIGGER game_glicko2_calibrated_bot_event_insert_guard
  BEFORE INSERT ON game_glicko2_rating_events FOR EACH ROW
  WHEN (NEW.opponent_kind = 'calibrated_bot')
  EXECUTE FUNCTION public.validate_calibrated_bot_rating_event_insert();
CREATE CONSTRAINT TRIGGER game_glicko2_calibrated_bot_event_commit_guard
  AFTER INSERT ON game_glicko2_rating_events DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.opponent_kind = 'calibrated_bot')
  EXECUTE FUNCTION public.validate_calibrated_bot_rating_event_commit();

CREATE OR REPLACE FUNCTION public.validate_glicko2_state_transition()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.game_glicko2_rating_events event
     WHERE event.player_key = OLD.player_key
       AND event.rating_before IS NOT DISTINCT FROM OLD.rating
       AND event.rating_deviation_before IS NOT DISTINCT FROM OLD.rating_deviation
       AND event.volatility_before IS NOT DISTINCT FROM OLD.volatility
       AND event.rated_game_count_before IS NOT DISTINCT FROM OLD.rated_game_count
       AND event.last_rating_period_at_before IS NOT DISTINCT FROM OLD.last_rating_period_at
       AND event.rating_after IS NOT DISTINCT FROM NEW.rating
       AND event.rating_deviation_after IS NOT DISTINCT FROM NEW.rating_deviation
       AND event.volatility_after IS NOT DISTINCT FROM NEW.volatility
       AND event.rated_game_count_after IS NOT DISTINCT FROM NEW.rated_game_count
       AND event.last_rating_period_at_after IS NOT DISTINCT FROM NEW.last_rating_period_at
       AND event.algorithm_version IS NOT DISTINCT FROM NEW.algorithm_version
       AND event.rating_period_at > OLD.last_rating_period_at
  ) THEN
    RAISE EXCEPTION 'Global rating state changes require matching immutable game evidence.' USING ERRCODE = '23514';
  END IF;
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS player_glicko2_ratings_transition_guard ON player_glicko2_ratings;
CREATE TRIGGER player_glicko2_ratings_transition_guard
  BEFORE UPDATE ON player_glicko2_ratings FOR EACH ROW
  EXECUTE FUNCTION public.validate_glicko2_state_transition();

ALTER TABLE calibrated_bot_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE calibrated_bot_profile_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE calibrated_bot_profile_activation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_calibrated_bot_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_calibrated_bot_actions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON calibrated_bot_profiles,calibrated_bot_profile_configurations,
  calibrated_bot_profile_activation_events,game_calibrated_bot_bindings,
  game_calibrated_bot_actions FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_calibrated_bot_evidence_mutation(),
  public.validate_calibrated_bot_activation(),public.validate_calibrated_bot_binding(),
  public.validate_calibrated_bot_action_insert(),public.guard_bound_game_bot_identity(),
  public.validate_calibrated_bot_rating_event_insert(),
  public.validate_calibrated_bot_rating_event_commit() FROM PUBLIC;

DO $$
DECLARE relation_name TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT ON calibrated_bot_profiles,calibrated_bot_profile_configurations,
      calibrated_bot_profile_activation_events TO gostone_app;
    GRANT SELECT,INSERT ON game_calibrated_bot_bindings,game_calibrated_bot_actions TO gostone_app;
    FOREACH relation_name IN ARRAY ARRAY[
      'calibrated_bot_profiles','calibrated_bot_profile_configurations',
      'calibrated_bot_profile_activation_events','game_calibrated_bot_bindings',
      'game_calibrated_bot_actions'
    ] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE schemaname = 'public'
          AND tablename = relation_name AND policyname = 'gostone_app_server_read'
      ) THEN
        EXECUTE format('CREATE POLICY gostone_app_server_read ON public.%I FOR SELECT TO gostone_app USING (true)', relation_name);
      END IF;
    END LOOP;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public'
      AND tablename='game_calibrated_bot_bindings' AND policyname='gostone_app_server_insert') THEN
      CREATE POLICY gostone_app_server_insert ON game_calibrated_bot_bindings
        FOR INSERT TO gostone_app WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public'
      AND tablename='game_calibrated_bot_actions' AND policyname='gostone_app_server_insert') THEN
      CREATE POLICY gostone_app_server_insert ON game_calibrated_bot_actions
        FOR INSERT TO gostone_app WITH CHECK (true);
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON calibrated_bot_profiles,calibrated_bot_profile_configurations,
      calibrated_bot_profile_activation_events,game_calibrated_bot_bindings,
      game_calibrated_bot_actions FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON calibrated_bot_profiles,calibrated_bot_profile_configurations,
      calibrated_bot_profile_activation_events,game_calibrated_bot_bindings,
      game_calibrated_bot_actions FROM authenticated;
  END IF;
END
$$;
-- Browser-local GoStone model bindings and immutable rated action evidence.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE game_bots DROP CONSTRAINT IF EXISTS game_bots_rating_mode_check;
ALTER TABLE game_bots ADD CONSTRAINT game_bots_rating_mode_check
  CHECK (rating_mode IN ('unrated','calibrated-v1','browser-v1'));

CREATE TABLE IF NOT EXISTS game_browser_bot_bindings (
  game_id UUID PRIMARY KEY REFERENCES games(id) ON DELETE RESTRICT,
  bot_player_key TEXT NOT NULL CHECK (bot_player_key LIKE 'bot:%'),
  bot_color TEXT NOT NULL CHECK (bot_color IN ('black','white')),
  human_player_key TEXT NOT NULL CHECK (
    human_player_key LIKE 'user:%' OR human_player_key LIKE 'guest:%'
  ),
  model_contract_version TEXT NOT NULL CHECK (model_contract_version = 'gostone-browser-bot-v1'),
  model_version TEXT NOT NULL CHECK (model_version ~ '^v[1-9][0-9]*$'),
  model_sha256 TEXT NOT NULL CHECK (model_sha256 ~ '^[0-9a-f]{64}$'),
  binding_version TEXT NOT NULL CHECK (binding_version = 'browser-bot-binding-v1'),
  configuration_key TEXT NOT NULL CHECK (configuration_key ~ '^[0-9a-f]{64}$'),
  opponent_rating NUMERIC(12,6) NOT NULL CHECK (opponent_rating BETWEEN 100 AND 3000),
  opponent_rating_deviation NUMERIC(12,6) NOT NULL
    CHECK (opponent_rating_deviation > 0 AND opponent_rating_deviation <= 350),
  strength_value NUMERIC(8,7) NOT NULL CHECK (strength_value BETWEEN 0 AND 1),
  credit_mode TEXT NOT NULL CHECK (credit_mode = 'fixed-versioned-profile'),
  bound_game_version INT NOT NULL CHECK (bound_game_version = 0),
  bound_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (game_id,bot_player_key),
  CHECK (bot_player_key <> human_player_key)
);

CREATE TABLE IF NOT EXISTS game_browser_bot_actions (
  game_id UUID NOT NULL REFERENCES game_browser_bot_bindings(game_id) ON DELETE RESTRICT,
  action_sequence INT NOT NULL CHECK (action_sequence > 0),
  request_identity TEXT NOT NULL CHECK (LENGTH(request_identity) BETWEEN 1 AND 200),
  action_kind TEXT NOT NULL CHECK (action_kind IN ('move','pass')),
  move_number INT NOT NULL CHECK (move_number > 0),
  x INT CHECK (x IS NULL OR x BETWEEN 0 AND 18),
  y INT CHECK (y IS NULL OR y BETWEEN 0 AND 18),
  model_contract_version TEXT NOT NULL CHECK (model_contract_version = 'gostone-browser-bot-v1'),
  model_version TEXT NOT NULL,
  model_sha256 TEXT NOT NULL CHECK (model_sha256 ~ '^[0-9a-f]{64}$'),
  worker_id TEXT NOT NULL CHECK (worker_id = 'browser'),
  completed_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (game_id,action_sequence),
  UNIQUE (game_id,request_identity),
  CHECK (
    (action_kind = 'move' AND x IS NOT NULL AND y IS NOT NULL)
    OR (action_kind = 'pass' AND x IS NULL AND y IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_browser_bot_action_move_once
  ON game_browser_bot_actions(game_id,move_number);

ALTER TABLE game_glicko2_rating_events
  DROP CONSTRAINT IF EXISTS game_glicko2_rating_events_opponent_kind_check;
ALTER TABLE game_glicko2_rating_events
  ADD CONSTRAINT game_glicko2_rating_events_opponent_kind_check
  CHECK (opponent_kind IN ('registered_human','calibrated_bot','browser_bot'));

ALTER TABLE game_glicko2_rating_events
  DROP CONSTRAINT IF EXISTS game_glicko2_rating_events_opponent_check;
ALTER TABLE game_glicko2_rating_events
  ADD CONSTRAINT game_glicko2_rating_events_opponent_check CHECK (COALESCE((
    (opponent_kind = 'registered_human' AND opponent_key LIKE 'user:%'
      AND opponent_profile_version IS NULL AND opponent_profile_id IS NULL
      AND opponent_profile_fingerprint IS NULL AND opponent_binding_version IS NULL
      AND opponent_configuration_key IS NULL AND opponent_credit_mode IS NULL)
    OR
    (opponent_kind = 'calibrated_bot' AND opponent_key LIKE 'bot:%'
      AND opponent_profile_version IS NOT NULL AND opponent_profile_id IS NOT NULL
      AND opponent_profile_fingerprint ~ '^sha256:[0-9a-f]{64}$'
      AND opponent_binding_version = 'bot-opponent-binding-v1'
      AND opponent_configuration_key ~ '^[0-9a-f]{64}$'
      AND opponent_credit_mode = 'fixed-versioned-profile')
    OR
    (opponent_kind = 'browser_bot' AND opponent_key LIKE 'bot:%'
      AND opponent_profile_version = 'gostone-browser-bot-v1'
      AND opponent_profile_id ~ '^bot:gostone-browser:v[1-9][0-9]*$'
      AND opponent_profile_fingerprint ~ '^sha256:[0-9a-f]{64}$'
      AND opponent_binding_version = 'browser-bot-binding-v1'
      AND opponent_configuration_key ~ '^[0-9a-f]{64}$'
      AND opponent_credit_mode = 'fixed-versioned-profile')
  ), FALSE));

ALTER TABLE game_browser_bot_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_browser_bot_actions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON game_browser_bot_bindings,game_browser_bot_actions FROM PUBLIC;

DO $browser_bot_access$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT,INSERT ON game_browser_bot_bindings,game_browser_bot_actions TO gostone_app;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public'
      AND tablename='game_browser_bot_bindings' AND policyname='gostone_app_server_access') THEN
      CREATE POLICY gostone_app_server_access ON game_browser_bot_bindings
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public'
      AND tablename='game_browser_bot_actions' AND policyname='gostone_app_server_access') THEN
      CREATE POLICY gostone_app_server_access ON game_browser_bot_actions
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON game_browser_bot_bindings,game_browser_bot_actions FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON game_browser_bot_bindings,game_browser_bot_actions FROM authenticated;
  END IF;
END
$browser_bot_access$;

-- Friendly games are deliberately outside every rating pool. Keep that
-- invariant at the database boundary as well as in the finalizer.
CREATE OR REPLACE FUNCTION public.reject_friendly_game_rating_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.games WHERE id=NEW.game_id AND game_type='friendly') THEN
    RAISE EXCEPTION 'Friendly games cannot produce rating evidence.' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS friendly_game_rating_event_guard ON game_glicko2_rating_events;
CREATE TRIGGER friendly_game_rating_event_guard
  BEFORE INSERT ON game_glicko2_rating_events
  FOR EACH ROW EXECUTE FUNCTION public.reject_friendly_game_rating_event();

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS analysis_unlimited BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE game_analysis_jobs
  ADD COLUMN IF NOT EXISTS requested_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_game_analysis_jobs_requester
  ON game_analysis_jobs(requested_by_user_id, created_at DESC)
  WHERE requested_by_user_id IS NOT NULL;

-- Replace random whole-game daily positions with the deterministic 20-problem cycle.
-- Earlier daily history remains available; only dates owned by this cycle are rebuilt.
DELETE FROM puzzle_attempts
 WHERE puzzle_id IN (
   SELECT id
     FROM puzzles
    WHERE kind = 'daily'
      AND daily_date >= DATE '2026-09-08'
 );

DELETE FROM puzzle_generation_jobs
 WHERE kind = 'daily'
   AND target_date >= DATE '2026-09-08';

DELETE FROM puzzles
 WHERE kind = 'daily'
   AND daily_date >= DATE '2026-09-08';

ALTER TABLE puzzles
  DROP CONSTRAINT IF EXISTS puzzles_category_shape_check;
ALTER TABLE puzzles
  ADD CONSTRAINT puzzles_category_shape_check CHECK (
    (category IS NULL AND rank_kyu IS NULL AND collection_order IS NULL AND variation IS NULL)
    OR (
      kind = 'practice'
      AND board_size = 13
      AND category IN ('life_and_death', 'tesuji', 'capturing_race', 'endgame')
      AND rank_kyu BETWEEN 1 AND 30
      AND collection_order BETWEEN 1 AND 10
      AND jsonb_typeof(variation) = 'object'
      AND variation ? 'version'
      AND variation ? 'mainLine'
      AND variation ? 'refutations'
    )
    OR (
      kind = 'daily'
      AND board_size = 13
      AND daily_date IS NOT NULL
      AND category IN ('life_and_death', 'tesuji', 'capturing_race', 'endgame')
      AND rank_kyu BETWEEN 1 AND 30
      AND collection_order BETWEEN 1 AND 20
      AND jsonb_typeof(variation) = 'object'
      AND variation ? 'version'
      AND variation ? 'mainLine'
      AND variation ? 'refutations'
    )
  );
-- Current rules activation. Historical Chinese rows retain their exact tuple;
-- new application writes use Japanese territory scoring.
ALTER TABLE games
  ALTER COLUMN komi SET DEFAULT 6.5,
  ALTER COLUMN rules SET DEFAULT 'japanese',
  ALTER COLUMN rules_profile SET DEFAULT 'japanese-1989-gostone-v1',
  ALTER COLUMN scoring_method SET DEFAULT 'territory';

ALTER TABLE matchmaking_queue
  DROP CONSTRAINT IF EXISTS matchmaking_queue_rules_profile_compatibility_check;
ALTER TABLE matchmaking_queue
  ADD CONSTRAINT matchmaking_queue_rules_profile_compatibility_check CHECK (
    rules_profile IN ('legacy-immediate-area', 'chinese-2002-gostone-v1', 'japanese-1989-gostone-v1')
  );
ALTER TABLE matchmaking_queue
  ALTER COLUMN rules_profile SET DEFAULT 'japanese-1989-gostone-v1';

ALTER TABLE matchmaking_queue
  DROP CONSTRAINT IF EXISTS matchmaking_queue_adaptive_state_check;
ALTER TABLE matchmaking_queue
  ADD CONSTRAINT matchmaking_queue_adaptive_state_check CHECK (
    matchmaking_policy_version IS NULL
    OR COALESCE((
      matchmaking_policy_version = 'adaptive-global-glicko-match-v1'
      AND (
        (rules_snapshot = 'chinese' AND scoring_method_snapshot = 'area')
        OR (
          rules_snapshot = 'japanese'
          AND rules_version_snapshot = 'japanese-1989-gostone-v1'
          AND scoring_method_snapshot = 'territory'
          AND komi_snapshot = 6.5
          AND handicap_snapshot = 0
        )
      )
      AND LENGTH(rules_version_snapshot) BETWEEN 1 AND 120
      AND komi_snapshot IS NOT NULL
      AND handicap_snapshot >= 0
      AND preference_revision > 0
      AND bot_match_preference IN ('never', 'calibrated-rated-after-wait')
      AND abandonment_risk IN ('normal', 'elevated', 'restricted')
      AND abandonment_policy_version = 'abandonment-risk-v1'
      AND abandonment_evaluated_at IS NOT NULL
      AND handicap_preference IN ('even-only', 'verified-handicap-ok')
      AND (
        (match_pool = 'registered-rated'
         AND player_key LIKE 'user:%'
         AND display_preference_snapshot IN ('rank-primary','rating-primary','both')
         AND rating_snapshot BETWEEN -10000 AND 10000
         AND rating_deviation_snapshot > 0 AND rating_deviation_snapshot <= 10000
         AND rating_algorithm_version = 'glicko2-v1-tau-0.5'
         AND rating_state_updated_at IS NOT NULL)
        OR
        (match_pool = 'guest-unrated'
         AND player_key LIKE 'guest:%'
         AND rating_snapshot IS NULL
         AND rating_deviation_snapshot IS NULL
         AND display_preference_snapshot IS NULL
         AND rating_algorithm_version IS NULL
         AND rating_state_updated_at IS NULL
         AND bot_match_preference = 'never')
      )
      AND (
        (reliable_latency_ms IS NULL AND latency_evidence_version IS NULL
         AND latency_observed_at IS NULL)
        OR
        (reliable_latency_ms BETWEEN 0 AND 2000
         AND latency_evidence_version = 'server-rtt-v1'
         AND latency_observed_at IS NOT NULL)
      )
    ), FALSE)
  );

ALTER TABLE game_scoring_state ALTER COLUMN expires_at DROP NOT NULL;

ALTER TABLE game_scoring_resume_events DROP CONSTRAINT IF EXISTS game_scoring_resume_events_rules_check;
ALTER TABLE game_scoring_resume_events DROP CONSTRAINT IF EXISTS game_scoring_resume_events_rules_profile_check;
ALTER TABLE game_scoring_resume_events DROP CONSTRAINT IF EXISTS game_scoring_resume_events_scoring_method_check;
ALTER TABLE game_scoring_resume_events DROP CONSTRAINT IF EXISTS game_scoring_resume_events_komi_check;
ALTER TABLE game_scoring_resume_events DROP CONSTRAINT IF EXISTS game_scoring_resume_events_claim_shape_check;
ALTER TABLE game_scoring_resume_events ALTER COLUMN scoring_expires_at DROP NOT NULL;
ALTER TABLE game_scoring_resume_events
  ADD CONSTRAINT game_scoring_resume_events_rules_check CHECK (rules IN ('chinese', 'japanese')),
  ADD CONSTRAINT game_scoring_resume_events_rules_profile_check CHECK (
    rules_profile IN ('chinese-2002-gostone-v1', 'japanese-1989-gostone-v1')
  ),
  ADD CONSTRAINT game_scoring_resume_events_scoring_method_check CHECK (scoring_method IN ('area', 'territory')),
  ADD CONSTRAINT game_scoring_resume_events_komi_check CHECK (komi IN (6.5, 7.5)),
  ADD CONSTRAINT game_scoring_resume_events_claim_shape_check CHECK (
    (
      resume_claim IN ('dead', 'alive')
      AND requested_by_color IS NOT NULL
      AND disputed_x IS NOT NULL AND disputed_y IS NOT NULL
      AND (
        (rules = 'chinese' AND scoring_expires_at IS NOT NULL
          AND resumed_at < scoring_expires_at
          AND ((resume_claim = 'dead' AND resumed_to_move = requested_by_color)
            OR (resume_claim = 'alive' AND resumed_to_move <> requested_by_color)))
        OR (rules = 'japanese' AND scoring_expires_at IS NULL
          AND resumed_to_move <> requested_by_color)
      )
    )
    OR (
      resume_claim = 'deadline'
      AND requested_by_color IS NULL
      AND disputed_x IS NULL AND disputed_y IS NULL
      AND resumed_to_move = fallback_to_move
      AND scoring_expires_at IS NOT NULL
      AND scoring_expires_at <= resumed_at
    )
  );

-- Daily puzzles are fixed catalog content. Only practice puzzles remain worker jobs.
DELETE FROM puzzle_generation_jobs
 WHERE kind = 'daily';

ALTER TABLE puzzles
  DROP CONSTRAINT IF EXISTS puzzles_visits_check;
ALTER TABLE puzzles
  ADD CONSTRAINT puzzles_visits_check CHECK (visits BETWEEN 0 AND 10000);

-- A deployment may replace today's former KataGo variation with its static,
-- one-move catalog answer. Clear only unfinished variation progress so the
-- existing daily row and completed attempts remain valid.
UPDATE puzzle_attempts attempt
   SET variation_progress = '[]'::jsonb,
       variation_revision = LEAST(1000, attempt.variation_revision + 1)
 WHERE NOT attempt.solved
   AND attempt.puzzle_id IN (
     SELECT id
       FROM puzzles
      WHERE kind = 'daily'
        AND daily_date >= CURRENT_DATE
   );

-- New accounts without a claimed rank now start at the 30 kyu anchor.
-- Existing v1 claims remain immutable and keep their original evidence.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE player_initial_rating_claims
  DROP CONSTRAINT IF EXISTS player_initial_rating_claims_policy_version_check;

ALTER TABLE player_initial_rating_claims
  ADD CONSTRAINT player_initial_rating_claims_policy_version_check
  CHECK (policy_version IN ('starting-strength-v1', 'starting-strength-v2'));

-- Add the first 200 public-domain Gokyo Shumyo positions as a static
-- historical catalog. Worker-generated practice jobs remain limited to the
-- four modern curriculum categories.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE puzzles
  DROP CONSTRAINT IF EXISTS puzzles_category_shape_check;

ALTER TABLE puzzles
  ADD CONSTRAINT puzzles_category_shape_check CHECK (
    (category IS NULL AND rank_kyu IS NULL AND collection_order IS NULL AND variation IS NULL)
    OR (
      kind = 'practice'
      AND board_size = 13
      AND category IN ('life_and_death', 'tesuji', 'capturing_race', 'endgame')
      AND rank_kyu BETWEEN 1 AND 30
      AND collection_order BETWEEN 1 AND 10
      AND jsonb_typeof(variation) = 'object'
      AND variation ? 'version'
      AND variation ? 'mainLine'
      AND variation ? 'refutations'
    )
    OR (
      kind = 'practice'
      AND board_size = 19
      AND rank_kyu BETWEEN 1 AND 30
      AND (
        (category = 'gokyo_life' AND collection_order BETWEEN 1 AND 103)
        OR (category = 'gokyo_death' AND collection_order BETWEEN 1 AND 71)
        OR (category = 'gokyo_ko' AND collection_order BETWEEN 1 AND 26)
      )
      AND jsonb_typeof(variation) = 'object'
      AND variation ? 'version'
      AND variation ? 'mainLine'
      AND variation ? 'refutations'
    )
    OR (
      kind = 'daily'
      AND board_size = 13
      AND daily_date IS NOT NULL
      AND category IN ('life_and_death', 'tesuji', 'capturing_race', 'endgame')
      AND rank_kyu BETWEEN 1 AND 30
      AND collection_order BETWEEN 1 AND 40
      AND jsonb_typeof(variation) = 'object'
      AND variation ? 'version'
      AND variation ? 'mainLine'
      AND variation ? 'refutations'
    )
  );

-- Persistent, account-bound state for the interactive beginner learning path.
CREATE TABLE IF NOT EXISTS learn_progress (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  completed_lesson_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  current_lesson_id TEXT NOT NULL DEFAULT 's1-board',
  completed_stages JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_step_by_lesson JSONB NOT NULL DEFAULT '{}'::jsonb,
  challenge_results JSONB NOT NULL DEFAULT '{}'::jsonb,
  opening_progress JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT learn_progress_completed_lesson_ids_check CHECK (jsonb_typeof(completed_lesson_ids) = 'array'),
  CONSTRAINT learn_progress_completed_stages_check CHECK (jsonb_typeof(completed_stages) = 'array'),
  CONSTRAINT learn_progress_last_step_check CHECK (jsonb_typeof(last_step_by_lesson) = 'object'),
  CONSTRAINT learn_progress_challenge_results_check CHECK (jsonb_typeof(challenge_results) = 'object'),
  CONSTRAINT learn_progress_opening_progress_check CHECK (jsonb_typeof(opening_progress) = 'object')
);

ALTER TABLE learn_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON learn_progress FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON learn_progress FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON learn_progress FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE ON learn_progress TO gostone_app;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'learn_progress' AND policyname = 'gostone_app_learn_progress_access') THEN
      CREATE POLICY gostone_app_learn_progress_access ON learn_progress
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END
$$;
-- Persist one board-placement choice across web, Android, and iOS.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE player_rating_preferences
  ADD COLUMN IF NOT EXISTS board_placement TEXT NOT NULL DEFAULT 'zoom';

ALTER TABLE player_rating_preferences
  DROP CONSTRAINT IF EXISTS player_rating_preferences_board_placement_check;

ALTER TABLE player_rating_preferences
  ADD CONSTRAINT player_rating_preferences_board_placement_check
  CHECK (board_placement IN ('zoom', 'direct'));
-- Exchange a short-lived, one-use native OAuth code for a server-side session.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE mobile_oauth_handoffs (
  code_hash TEXT PRIMARY KEY CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  code_challenge TEXT NOT NULL CHECK (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
  provider TEXT NOT NULL CHECK (provider IN ('google', 'apple')),
  provider_subject TEXT NOT NULL CHECK (CHAR_LENGTH(provider_subject) BETWEEN 1 AND 255),
  email TEXT CHECK (email IS NULL OR CHAR_LENGTH(email) <= 320),
  email_verified BOOLEAN NOT NULL DEFAULT false,
  display_name TEXT CHECK (display_name IS NULL OR CHAR_LENGTH(display_name) <= 255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  expires_at TIMESTAMPTZ NOT NULL,
  CHECK (expires_at > created_at)
);

CREATE INDEX idx_mobile_oauth_handoffs_expires
  ON mobile_oauth_handoffs(expires_at);

ALTER TABLE mobile_oauth_handoffs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mobile_oauth_handoffs FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON mobile_oauth_handoffs FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON mobile_oauth_handoffs FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, DELETE ON mobile_oauth_handoffs TO gostone_app;
    CREATE POLICY gostone_app_mobile_oauth_access ON mobile_oauth_handoffs
      FOR ALL TO gostone_app USING (true) WITH CHECK (true);
  END IF;
END
$$;
-- Repair installations where the migration ledger advanced without the
-- account-wide board placement preference being present.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE player_rating_preferences
  ADD COLUMN IF NOT EXISTS board_placement TEXT NOT NULL DEFAULT 'zoom';

ALTER TABLE player_rating_preferences
  DROP CONSTRAINT IF EXISTS player_rating_preferences_board_placement_check;

ALTER TABLE player_rating_preferences
  ADD CONSTRAINT player_rating_preferences_board_placement_check
  CHECK (board_placement IN ('zoom', 'direct'));
-- Publish small KataGo previews while the scale-to-zero worker continues the
-- full-quality analysis in the background.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS analysis_unlimited BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE game_analysis_jobs
  ADD COLUMN IF NOT EXISTS progress JSONB;

ALTER TABLE game_analysis_jobs
  DROP CONSTRAINT IF EXISTS game_analysis_jobs_result_shape_check;

ALTER TABLE game_analysis_jobs
  ADD CONSTRAINT game_analysis_jobs_result_shape_check CHECK (
    (
      status = 'completed'
      AND result IS NOT NULL
      AND completed_at IS NOT NULL
      AND error_code IS NULL
      AND progress IS NULL
    )
    OR (
      status = 'running'
      AND completed_at IS NULL
      AND error_code IS NULL
      AND (result IS NULL OR progress IS NOT NULL)
    )
    OR (
      status IN ('queued', 'failed')
      AND result IS NULL
      AND progress IS NULL
      AND completed_at IS NULL
    )
  );

ALTER TABLE game_analysis_jobs
  DROP CONSTRAINT IF EXISTS game_analysis_jobs_progress_shape_check;

ALTER TABLE game_analysis_jobs
  ADD CONSTRAINT game_analysis_jobs_progress_shape_check CHECK (
    progress IS NULL
    OR (
      jsonb_typeof(progress) = 'object'
      AND progress->>'phase' IN ('preview', 'quality')
      AND jsonb_typeof(progress->'completedMoves') = 'number'
      AND jsonb_typeof(progress->'refinedMoves') = 'number'
      AND jsonb_typeof(progress->'totalMoves') = 'number'
    )
  );

UPDATE users
   SET analysis_unlimited = true,
       updated_at = NOW()
 WHERE LOWER(username) = 'rapha';

-- Account board cosmetics and completed-win unlocks.

ALTER TABLE users ADD COLUMN IF NOT EXISTS board_design TEXT NOT NULL DEFAULT 'default';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_board_design_check;
ALTER TABLE users ADD CONSTRAINT users_board_design_check
  CHECK (board_design IN ('default', 'light-oak', 'dark-slate', 'white-porcelain', 'sage', 'bordeaux'));

CREATE INDEX IF NOT EXISTS idx_games_finished_winner
  ON games(winner_key)
  WHERE status = 'finished' AND finished_at IS NOT NULL AND black_player_key <> white_player_key;

-- One private, account-bound answer to the optional analysis price survey.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS analysis_price_votes (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  monthly_price_eur SMALLINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  CONSTRAINT analysis_price_votes_price_check
    CHECK (monthly_price_eur IN (3, 5, 8, 12))
);

ALTER TABLE analysis_price_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON analysis_price_votes FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON analysis_price_votes FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON analysis_price_votes FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE ON analysis_price_votes TO gostone_app;
    IF NOT EXISTS (
      SELECT 1
        FROM pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'analysis_price_votes'
         AND policyname = 'gostone_app_analysis_price_votes_access'
    ) THEN
      CREATE POLICY gostone_app_analysis_price_votes_access ON analysis_price_votes
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END
$$;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS account_deletion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_key TEXT CHECK (player_key ~ '^(user|guest):[0-9a-f-]{36}$'),
  confirmation_email TEXT CHECK (confirmation_email IS NULL OR CHAR_LENGTH(confirmation_email) <= 320),
  receipt_hash TEXT NOT NULL UNIQUE CHECK (receipt_hash ~ '^[0-9a-f]{64}$'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed')),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  due_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  CHECK (due_at > requested_at),
  CHECK (
    (status <> 'completed' AND player_key IS NOT NULL AND completed_at IS NULL)
    OR (status = 'completed' AND player_key IS NULL AND confirmation_email IS NULL
        AND completed_at IS NOT NULL AND completed_at >= requested_at)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_account_deletion_requests_open_player
  ON account_deletion_requests (player_key) WHERE status <> 'completed';
CREATE INDEX IF NOT EXISTS idx_account_deletion_requests_due
  ON account_deletion_requests (due_at) WHERE status <> 'completed';

ALTER TABLE account_deletion_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON account_deletion_requests FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON account_deletion_requests FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON account_deletion_requests FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE ON account_deletion_requests TO gostone_app;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public'
        AND tablename = 'account_deletion_requests'
        AND policyname = 'gostone_app_account_deletion_requests_access'
    ) THEN
      CREATE POLICY gostone_app_account_deletion_requests_access ON account_deletion_requests
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END
$$;

-- Keep the complete proposal with the agreement revision, not just dead stones.
DO $scoring_proposal_constraints$
BEGIN
IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'game_scoring_neutral_regions_array'
  AND conrelid = 'game_scoring_state'::regclass) THEN
ALTER TABLE game_scoring_state
  ADD COLUMN IF NOT EXISTS neutral_region_seeds JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS uncertain_stones JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS browser_bot_proposal_ready BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE game_scoring_state
  ADD CONSTRAINT game_scoring_neutral_regions_array CHECK (
    jsonb_typeof(neutral_region_seeds) = 'array' AND jsonb_array_length(neutral_region_seeds) <= 361
  ),
  ADD CONSTRAINT game_scoring_uncertain_stones_array CHECK (
    jsonb_typeof(uncertain_stones) = 'array' AND jsonb_array_length(uncertain_stones) <= 361
  ),
  ADD CONSTRAINT game_scoring_final_groups_resolved CHECK (
    finalized_at IS NULL OR uncertain_stones = '[]'::jsonb
  );
END IF;
END;
$scoring_proposal_constraints$;

-- Anonymous counters only: no accounts, cookies, IP addresses, or visitor IDs.
CREATE TABLE IF NOT EXISTS web_analytics_engagement (
  hour TIMESTAMPTZ NOT NULL,
  path TEXT NOT NULL CHECK (length(path) <= 160),
  views BIGINT NOT NULL DEFAULT 0 CHECK (views >= 0),
  visible_ms BIGINT NOT NULL DEFAULT 0 CHECK (visible_ms >= 0),
  PRIMARY KEY (hour, path)
);
ALTER TABLE web_analytics_engagement ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON web_analytics_engagement FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON web_analytics_engagement FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON web_analytics_engagement FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE ON web_analytics_engagement TO gostone_app;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
      AND tablename = 'web_analytics_engagement' AND policyname = 'gostone_app_engagement_access') THEN
      CREATE POLICY gostone_app_engagement_access ON web_analytics_engagement
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- Repair deployments that skipped 038: imported answers need no engine search.
-- Preserve all catalog rows, attempts, permissions and historical engine counts.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
ALTER TABLE puzzles DROP CONSTRAINT IF EXISTS puzzles_visits_check;
ALTER TABLE puzzles ADD CONSTRAINT puzzles_visits_check CHECK (visits BETWEEN 0 AND 10000);

-- Mobile coach beta: enabled only for individually invited accounts.
ALTER TABLE users ADD COLUMN IF NOT EXISTS coach_beta_enabled BOOLEAN NOT NULL DEFAULT false;

-- Explicitly invited beta account; every other account remains opt-in.
UPDATE users SET coach_beta_enabled = true WHERE lower(username) = 'rapha';
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- Provider email stays on auth_identities; never link accounts by email.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT
  CHECK (email IS NULL OR (email = lower(btrim(email)) AND char_length(email) BETWEEN 3 AND 254));
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS password_reset_codes (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  expires_at TIMESTAMPTZ NOT NULL,
  delivered BOOLEAN NOT NULL DEFAULT false,
  CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_password_reset_codes_expires ON password_reset_codes (expires_at);
ALTER TABLE password_reset_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON password_reset_codes FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON password_reset_codes FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON password_reset_codes FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON password_reset_codes TO gostone_app;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'password_reset_codes' AND policyname = 'gostone_app_password_reset_access') THEN
      CREATE POLICY gostone_app_password_reset_access ON password_reset_codes
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END
$$;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- Repair installations whose migration ledger advanced without the disabled
-- request table. This is safe when migration 049 was already applied correctly.
CREATE TABLE IF NOT EXISTS account_deletion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_key TEXT CHECK (player_key ~ '^(user|guest):[0-9a-f-]{36}$'),
  confirmation_email TEXT CHECK (confirmation_email IS NULL OR CHAR_LENGTH(confirmation_email) <= 320),
  receipt_hash TEXT NOT NULL UNIQUE CHECK (receipt_hash ~ '^[0-9a-f]{64}$'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed')),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  due_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  CHECK (due_at > requested_at),
  CHECK (
    (status <> 'completed' AND player_key IS NOT NULL AND completed_at IS NULL)
    OR (status = 'completed' AND player_key IS NULL AND confirmation_email IS NULL
        AND completed_at IS NOT NULL AND completed_at >= requested_at)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_account_deletion_requests_open_player
  ON account_deletion_requests (player_key) WHERE status <> 'completed';
CREATE INDEX IF NOT EXISTS idx_account_deletion_requests_due
  ON account_deletion_requests (due_at) WHERE status <> 'completed';

ALTER TABLE account_deletion_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON account_deletion_requests FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON account_deletion_requests FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON account_deletion_requests FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE ON account_deletion_requests TO gostone_app;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public'
        AND tablename = 'account_deletion_requests'
        AND policyname = 'gostone_app_account_deletion_requests_access'
    ) THEN
      CREATE POLICY gostone_app_account_deletion_requests_access ON account_deletion_requests
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END
$$;

-- Claims already permit deletion only after the owning user has been removed.
-- Use that existing cascade exception without weakening the immutable guards.
ALTER TABLE player_initial_rating_claims
  DROP CONSTRAINT IF EXISTS player_initial_rating_claims_user_id_fkey,
  ADD CONSTRAINT player_initial_rating_claims_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- Historical rating evidence outlives the account and its current rating state.
-- Insert/commit triggers still require and validate both live rating states.
-- UPDATE, DELETE and TRUNCATE guards on the evidence remain in force.
ALTER TABLE game_glicko2_rating_events
  DROP CONSTRAINT IF EXISTS game_glicko2_rating_events_player_fk;

-- Keep Apple revocation credentials encrypted, including before registration
-- finishes. They never travel through browser/native handoffs or API responses.
CREATE TABLE IF NOT EXISTS apple_revocation_tokens (
  provider_subject TEXT PRIMARY KEY CHECK (CHAR_LENGTH(provider_subject) BETWEEN 1 AND 255),
  encrypted_token TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp()
);
ALTER TABLE apple_revocation_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON apple_revocation_tokens FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON apple_revocation_tokens FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON apple_revocation_tokens FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON apple_revocation_tokens TO gostone_app;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
      AND tablename = 'apple_revocation_tokens' AND policyname = 'gostone_app_apple_revocation_tokens_access') THEN
      CREATE POLICY gostone_app_apple_revocation_tokens_access ON apple_revocation_tokens
        FOR ALL TO gostone_app USING (true) WITH CHECK (true);
    END IF;
    GRANT DELETE ON account_deletion_requests TO gostone_app;
  END IF;
END
$$;
-- Server-only consent, moderation ownership, decisions and temporary restrictions.
CREATE TABLE IF NOT EXISTS community_acceptances (
  player_key TEXT PRIMARY KEY CHECK (player_key ~ '^(user|guest):[0-9a-f-]{36}$'),
  rules_version TEXT NOT NULL CHECK (length(rules_version) BETWEEN 1 AND 32),
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp()
);
CREATE TABLE IF NOT EXISTS moderation_moderators (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp()
);
-- One-time operator-requested provisioning: subsequent authorization uses only
-- the captured UUID. Deleting/recreating this username does not inherit access.
INSERT INTO moderation_moderators (user_id)
SELECT id FROM users WHERE username = 'rapha' ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS moderation_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  context_kind TEXT NOT NULL CHECK (context_kind IN ('game', 'friend')),
  context_id UUID NOT NULL,
  evidence_cursor BIGINT NOT NULL DEFAULT 0 CHECK (evidence_cursor >= 0),
  reporter_key TEXT NOT NULL,
  reported_key TEXT NOT NULL,
  category_code TEXT NOT NULL CHECK (category_code IN ('abuse_or_hate', 'threat_or_sexual_safety', 'fair_play', 'stalling_or_abandonment', 'spam_scam_or_identity', 'other')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (context_kind, context_id, reporter_key, evidence_cursor),
  CHECK (reporter_key <> reported_key)
);
INSERT INTO moderation_cases (context_kind, context_id, reporter_key, reported_key, category_code, created_at)
SELECT 'game', game_id, reporter_key, reported_key, category_code, created_at FROM player_reports ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS moderation_decisions (
  case_id UUID PRIMARY KEY REFERENCES moderation_cases(id) ON DELETE CASCADE,
  moderator_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('dismiss', 'remove_chat', 'suspend_7d', 'restore')),
  decided_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp()
);
CREATE TABLE IF NOT EXISTS player_restrictions (
  player_key TEXT PRIMARY KEY CHECK (player_key ~ '^(user|guest):[0-9a-f-]{36}$'),
  restricted_until TIMESTAMPTZ NOT NULL,
  source_case_id UUID REFERENCES moderation_cases(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp()
);
CREATE TABLE IF NOT EXISTS moderation_audit (
  id BIGSERIAL PRIMARY KEY,
  case_id UUID NOT NULL REFERENCES moderation_cases(id) ON DELETE CASCADE,
  moderator_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('dismiss', 'remove_chat', 'suspend_7d', 'restore')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp()
);
ALTER TABLE moderation_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON moderation_audit FROM PUBLIC;
ALTER TABLE game_messages ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ;
ALTER TABLE friend_messages ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS moderation_cases_triage ON moderation_cases(created_at, id);
CREATE INDEX IF NOT EXISTS moderation_cases_reporter ON moderation_cases(reporter_key);
CREATE INDEX IF NOT EXISTS moderation_cases_reported ON moderation_cases(reported_key);
CREATE INDEX IF NOT EXISTS game_messages_moderated ON game_messages(moderated_at, id) WHERE moderated_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS friend_messages_moderated ON friend_messages(moderated_at, id) WHERE moderated_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS player_reports_triage ON player_reports(created_at, game_id, reporter_key);
CREATE INDEX IF NOT EXISTS player_restrictions_expiry ON player_restrictions(restricted_until);

ALTER TABLE community_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE moderation_moderators ENABLE ROW LEVEL SECURITY;
ALTER TABLE moderation_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE moderation_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_restrictions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON community_acceptances, moderation_moderators, moderation_cases, moderation_decisions, moderation_audit, player_restrictions FROM PUBLIC;
DO $$
DECLARE role_name TEXT; table_name TEXT;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON community_acceptances, moderation_moderators, moderation_cases, moderation_decisions, moderation_audit, player_restrictions FROM %I', role_name);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gostone_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON community_acceptances, player_restrictions TO gostone_app;
    GRANT SELECT ON moderation_moderators TO gostone_app;
    GRANT UPDATE (moderated_at) ON game_messages TO gostone_app;
    GRANT SELECT, INSERT, DELETE ON moderation_cases TO gostone_app;
    GRANT SELECT, INSERT, UPDATE ON moderation_decisions TO gostone_app;
    GRANT SELECT, INSERT ON moderation_audit TO gostone_app;
    GRANT USAGE, SELECT ON SEQUENCE moderation_audit_id_seq TO gostone_app;
    GRANT UPDATE (moderated_at) ON friend_messages TO gostone_app;
    GRANT DELETE ON game_messages, friend_messages TO gostone_app;
    FOREACH table_name IN ARRAY ARRAY['community_acceptances', 'moderation_moderators', 'moderation_cases', 'moderation_decisions', 'moderation_audit', 'player_restrictions'] LOOP
      EXECUTE format('DROP POLICY IF EXISTS gostone_app_server_access ON %I', table_name);
      EXECUTE format('CREATE POLICY gostone_app_server_access ON %I TO gostone_app USING (true) WITH CHECK (true)', table_name);
    END LOOP;
  END IF;
END $$;

-- Remove newly introduced personal state through existing account/guest erasure.
CREATE OR REPLACE FUNCTION cleanup_community_identity() RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE identity_key TEXT;
BEGIN
  identity_key := CASE WHEN TG_TABLE_NAME = 'users' THEN 'user:' || (to_jsonb(OLD)->>'id')
    ELSE 'guest:' || (to_jsonb(OLD)->>'guest_id') END;
  DELETE FROM community_acceptances WHERE player_key = identity_key;
  DELETE FROM player_restrictions WHERE player_key = identity_key;
  RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS users_community_cleanup ON users;
CREATE TRIGGER users_community_cleanup AFTER DELETE ON users FOR EACH ROW EXECUTE FUNCTION cleanup_community_identity();
DROP TRIGGER IF EXISTS guests_community_cleanup ON guest_sessions;
CREATE TRIGGER guests_community_cleanup AFTER DELETE ON guest_sessions FOR EACH ROW EXECUTE FUNCTION cleanup_community_identity();

-- Capture immutable game reports atomically, including clients released earlier.
CREATE OR REPLACE FUNCTION enqueue_game_moderation_case() RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO moderation_cases (context_kind, context_id, reporter_key, reported_key, category_code, created_at)
  VALUES ('game', NEW.game_id, NEW.reporter_key, NEW.reported_key, NEW.category_code, NEW.created_at) ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS player_report_moderation_case ON player_reports;
CREATE TRIGGER player_report_moderation_case AFTER INSERT ON player_reports FOR EACH ROW EXECUTE FUNCTION enqueue_game_moderation_case();

-- Override inherited installation defaults before granting the minimum runtime
-- permissions. Moderator provisioning stays with the database operator.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gostone_app') THEN
    REVOKE ALL ON community_acceptances, moderation_moderators, moderation_cases,
      moderation_decisions, moderation_audit, player_restrictions FROM gostone_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON community_acceptances, player_restrictions TO gostone_app;
    GRANT SELECT ON moderation_moderators TO gostone_app;
    GRANT SELECT, INSERT, DELETE ON moderation_cases TO gostone_app;
    GRANT SELECT, INSERT, UPDATE ON moderation_decisions TO gostone_app;
    GRANT SELECT, INSERT ON moderation_audit TO gostone_app;
    REVOKE ALL ON SEQUENCE moderation_audit_id_seq FROM gostone_app;
    GRANT USAGE, SELECT ON SEQUENCE moderation_audit_id_seq TO gostone_app;
  END IF;
END $$;
CREATE TABLE tournament_settings (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  premium_hosting_enabled BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO tournament_settings (id) VALUES (true);

CREATE TABLE tournament_host_entitlements (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  premium_until TIMESTAMPTZ NOT NULL
);

CREATE TABLE tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL CHECK (kind IN ('private','monthly')),
  host_id UUID REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  code TEXT UNIQUE CHECK (code ~ '^[A-Z0-9]{10}$'),
  month TEXT CHECK (month ~ '^\d{4}-\d{2}$'),
  category INT CHECK (category BETWEEN 0 AND 3),
  format TEXT NOT NULL CHECK (format IN ('round_robin','knockout','league')),
  board_size INT NOT NULL CHECK (board_size IN (9,13,19)),
  time_control TEXT NOT NULL CHECK (time_control IN ('blitz','rapid','classic')),
  max_players INT NOT NULL CHECK (max_players BETWEEN 2 AND 32),
  status TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby','running','finished','cancelled')),
  round INT NOT NULL DEFAULT 0 CHECK (round >= 0),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  CHECK ((kind='private' AND code IS NOT NULL AND month IS NULL AND category IS NULL
          AND format IN ('round_robin','knockout')) OR
         (kind='monthly' AND code IS NULL AND month IS NOT NULL AND category IS NOT NULL
          AND format='league' AND ends_at > starts_at AND host_id IS NULL)),
  UNIQUE (month,category)
);
CREATE INDEX tournaments_host_idx ON tournaments(host_id) WHERE host_id IS NOT NULL;
CREATE INDEX tournaments_monthly_active_idx ON tournaments(ends_at) WHERE kind='monthly' AND status NOT IN ('finished','cancelled');

CREATE TABLE tournament_members (
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating_snapshot NUMERIC NOT NULL,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  queue_until TIMESTAMPTZ,
  PRIMARY KEY(tournament_id,user_id)
);
CREATE INDEX tournament_members_user_idx ON tournament_members(user_id,tournament_id);
CREATE INDEX tournament_members_queue_idx ON tournament_members(tournament_id,queue_until) WHERE queue_until IS NOT NULL;

CREATE TABLE tournament_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  round INT NOT NULL CHECK (round > 0),
  slot INT NOT NULL CHECK (slot >= 0),
  black_id UUID REFERENCES users(id) ON DELETE SET NULL,
  white_id UUID REFERENCES users(id) ON DELETE SET NULL,
  black_ready BOOLEAN NOT NULL DEFAULT false,
  white_ready BOOLEAN NOT NULL DEFAULT false,
  ready_deadline TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','playing','finished','void')),
  game_id UUID UNIQUE REFERENCES games(id) ON DELETE SET NULL,
  winner_id UUID REFERENCES users(id) ON DELETE SET NULL,
  result TEXT,
  finished_at TIMESTAMPTZ,
  CHECK (black_id IS NULL OR white_id IS NULL OR black_id <> white_id),
  CHECK (winner_id IS NULL OR winner_id=black_id OR winner_id=white_id),
  UNIQUE(tournament_id,round,slot)
);
CREATE INDEX tournament_matches_progress_idx ON tournament_matches(tournament_id,status,round);
CREATE INDEX tournament_matches_black_idx ON tournament_matches(black_id,tournament_id);
CREATE INDEX tournament_matches_white_idx ON tournament_matches(white_id,tournament_id);
CREATE INDEX tournament_matches_winner_idx ON tournament_matches(winner_id) WHERE winner_id IS NOT NULL;

CREATE TABLE tournament_invitations (
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY(tournament_id,user_id)
);
CREATE INDEX tournament_invitations_user_idx ON tournament_invitations(user_id);

CREATE TABLE tournament_trophies (
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place INT NOT NULL CHECK (place BETWEEN 1 AND 3),
  displayed BOOLEAN NOT NULL DEFAULT true,
  awarded_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY(tournament_id,user_id)
);
CREATE INDEX tournament_trophies_user_idx ON tournament_trophies(user_id,awarded_at DESC);

DO $$
DECLARE table_name TEXT; role_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['tournament_settings','tournament_host_entitlements','tournaments','tournament_members','tournament_matches','tournament_invitations','tournament_trophies'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',table_name);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC',table_name);
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
        EXECUTE format('REVOKE ALL ON %I FROM %I',table_name,role_name);
      END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='gostone_app') THEN
      EXECUTE format('REVOKE ALL ON %I FROM gostone_app',table_name);
      IF table_name IN ('tournament_settings','tournament_host_entitlements') THEN
        EXECUTE format('GRANT SELECT ON %I TO gostone_app',table_name);
      ELSE
        EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON %I TO gostone_app',table_name);
      END IF;
      EXECUTE format('CREATE POLICY gostone_app_server_access ON %I TO gostone_app USING (true) WITH CHECK (true)',table_name);
    END IF;
  END LOOP;
END $$;
-- Keep the existing Rapid pools: leaderboard groups do not restrict matchmaking.
ALTER TABLE tournaments ADD COLUMN monthly_mode TEXT NOT NULL DEFAULT 'rapid'
  CHECK (monthly_mode IN ('rapid','classic'));
ALTER TABLE tournaments ADD COLUMN schedule_hour INT NOT NULL DEFAULT -1
  CHECK (schedule_hour IN (-1,8,16,20));
UPDATE tournaments SET name='Monthly Rapid '||month
  WHERE kind='monthly' AND name='Monthly '||month;
-- Keep the old uniqueness target until the old website has been replaced.
ALTER TABLE tournament_settings ADD COLUMN monthly_classic_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE tournaments ADD UNIQUE(month,category,monthly_mode,schedule_hour);
ALTER TABLE tournaments ADD CHECK (
  (monthly_mode='rapid' AND schedule_hour=-1) OR
  (kind='monthly' AND monthly_mode='classic' AND category>=2 AND board_size=19
    AND time_control='classic' AND schedule_hour IN (8,16,20)));

ALTER TABLE tournament_members ADD COLUMN leaderboard_group INT NOT NULL DEFAULT 1 CHECK (leaderboard_group>0);
ALTER TABLE tournament_members ADD COLUMN no_shows INT NOT NULL DEFAULT 0 CHECK (no_shows>=0);
ALTER TABLE tournament_members ADD COLUMN withdrawn BOOLEAN NOT NULL DEFAULT false;
-- Freeze an initial group for existing entrants without disturbing their games.
WITH groups AS (
  SELECT tournament_id,user_id,((row_number() OVER
    (PARTITION BY tournament_id ORDER BY joined_at,user_id)-1)/24+1)::int AS group_no
  FROM tournament_members
) UPDATE tournament_members p SET leaderboard_group=g.group_no FROM groups g
WHERE p.tournament_id=g.tournament_id AND p.user_id=g.user_id;
CREATE INDEX tournament_members_group_idx ON tournament_members(tournament_id,leaderboard_group);
ALTER TABLE tournament_matches ADD COLUMN group_no INT NOT NULL DEFAULT 1 CHECK (group_no>0);
ALTER TABLE tournament_matches ADD COLUMN scheduled_at TIMESTAMPTZ;
ALTER TABLE tournament_matches ADD COLUMN attendance_recorded BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE tournament_trophies ADD COLUMN group_no INT NOT NULL DEFAULT 1 CHECK (group_no>0);

CREATE TABLE tournament_classic_penalties (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  blocked_month TEXT NOT NULL CHECK (blocked_month ~ '^\d{4}-\d{2}$'),
  PRIMARY KEY(user_id,tournament_id)
);
CREATE INDEX tournament_classic_penalties_month_idx ON tournament_classic_penalties(user_id,blocked_month);
CREATE INDEX tournament_classic_penalties_tournament_idx ON tournament_classic_penalties(tournament_id);
ALTER TABLE tournament_classic_penalties ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON tournament_classic_penalties FROM PUBLIC;
DO $$
DECLARE role_name TEXT;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
      EXECUTE format('REVOKE ALL ON tournament_classic_penalties FROM %I',role_name);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='gostone_app') THEN
    GRANT SELECT,INSERT,UPDATE,DELETE ON tournament_classic_penalties TO gostone_app;
    CREATE POLICY gostone_app_server_access ON tournament_classic_penalties
      TO gostone_app USING (true) WITH CHECK (true);
  END IF;
END $$;

-- Production: apply only after the website with migration-060 support is live.
-- Old builds use ON CONFLICT(month,category), so do not remove it beforehand.
ALTER TABLE tournaments DROP CONSTRAINT IF EXISTS tournaments_month_category_key;
UPDATE tournament_settings SET monthly_classic_enabled=true WHERE id=true;


ALTER TABLE tournaments ADD COLUMN rapid_game_limit INT NOT NULL DEFAULT 10
  CHECK (rapid_game_limit IN (5,10));
UPDATE tournaments SET rapid_game_limit=5
  WHERE kind='monthly' AND monthly_mode='rapid' AND status='finished';

ALTER TABLE tournament_members ADD COLUMN final_standing JSONB;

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
