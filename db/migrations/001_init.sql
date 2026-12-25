CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL CHECK (username ~ '^[A-Za-z0-9_]{3,16}$'),
  password_hash text NOT NULL,
  recovery_hash text NOT NULL,
  role text NOT NULL DEFAULT 'player' CHECK (role IN ('player','admin')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  status_reason text,
  rating int NOT NULL DEFAULT 1000,
  ranked_games int NOT NULL DEFAULT 0,
  wins int NOT NULL DEFAULT 0,
  losses int NOT NULL DEFAULT 0,
  bonus_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_username_key ON users (lower(username));
CREATE INDEX users_rating ON users (rating DESC);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);
CREATE TABLE user_devices (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  ip_hash text NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, device_id)
);
CREATE INDEX user_devices_device ON user_devices (device_id);

-- Points ledger: double entry and append only. Points have no cash value.
CREATE TABLE accounts (
  id text PRIMARY KEY,
  user_id uuid UNIQUE REFERENCES users(id),
  balance bigint NOT NULL DEFAULT 0,
  allow_negative boolean NOT NULL DEFAULT false,
  CONSTRAINT accounts_not_negative CHECK (allow_negative OR balance >= 0)
);
INSERT INTO accounts (id, allow_negative) VALUES ('sys:issue', true), ('sys:fees', false);
CREATE TABLE ledger_tx (
  id bigserial PRIMARY KEY,
  kind text NOT NULL,
  ref text NOT NULL UNIQUE,
  memo text,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE ledger_entries (
  id bigserial PRIMARY KEY,
  tx_id bigint NOT NULL REFERENCES ledger_tx(id),
  account_id text NOT NULL REFERENCES accounts(id),
  amount bigint NOT NULL CHECK (amount <> 0),
  balance_after bigint NOT NULL
);
CREATE INDEX ledger_entries_account ON ledger_entries (account_id, id DESC);
CREATE INDEX ledger_entries_tx ON ledger_entries (tx_id);
CREATE FUNCTION ledger_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT sum(amount) FROM ledger_entries WHERE tx_id = NEW.tx_id) <> 0 THEN
    RAISE EXCEPTION 'ledger transaction % does not balance', NEW.tx_id;
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER ledger_entries_balanced AFTER INSERT ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ledger_balanced();
CREATE FUNCTION append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% is append only', TG_TABLE_NAME; END $$;
CREATE TRIGGER ledger_entries_append BEFORE UPDATE OR DELETE ON ledger_entries FOR EACH ROW EXECUTE FUNCTION append_only();
CREATE TRIGGER ledger_tx_append BEFORE UPDATE OR DELETE ON ledger_tx FOR EACH ROW EXECUTE FUNCTION append_only();

CREATE TABLE tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  week_key text UNIQUE,
  mode text NOT NULL CHECK (mode IN ('quick','classic')),
  entry int NOT NULL CHECK (entry >= 0),
  bonus int NOT NULL CHECK (bonus >= 0),
  min_players int NOT NULL DEFAULT 4 CHECK (min_players >= 4),
  max_players int NOT NULL DEFAULT 64 CHECK (max_players <= 128),
  starts_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','running','finished','cancelled')),
  round int NOT NULL DEFAULT 0,
  rounds int NOT NULL DEFAULT 0,
  winner uuid REFERENCES users(id),
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX tournaments_status ON tournaments (status, starts_at);
CREATE TABLE tournament_players (
  tournament_id uuid NOT NULL REFERENCES tournaments(id),
  user_id uuid NOT NULL REFERENCES users(id),
  joined_at timestamptz NOT NULL DEFAULT now(),
  position int,
  out_round int,
  prize int NOT NULL DEFAULT 0,
  PRIMARY KEY (tournament_id, user_id)
);
CREATE INDEX tournament_players_user ON tournament_players (user_id);

CREATE TABLE matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('ranked','friend','tournament')),
  mode text NOT NULL CHECK (mode IN ('quick','classic')),
  stake int NOT NULL DEFAULT 0 CHECK (stake >= 0),
  fee int NOT NULL DEFAULT 0,
  status text NOT NULL CHECK (status IN ('waiting','active','finished','cancelled')),
  code text,
  p0 uuid NOT NULL REFERENCES users(id),
  p1 uuid REFERENCES users(id),
  state jsonb,
  seed text NOT NULL,
  seed_hash text NOT NULL,
  seq int NOT NULL DEFAULT 0,
  turn_deadline timestamptz,
  turn_since timestamptz,
  seen0 timestamptz NOT NULL DEFAULT now(),
  seen1 timestamptz NOT NULL DEFAULT now(),
  winner_seat int CHECK (winner_seat IN (0,1)),
  end_reason text,
  rating0 int, rating1 int, delta0 int, delta1 int,
  tournament_id uuid REFERENCES tournaments(id),
  round int,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  CHECK (p0 <> p1)
);
CREATE UNIQUE INDEX matches_code ON matches (code) WHERE status = 'waiting';
CREATE INDEX matches_p0 ON matches (p0, created_at DESC);
CREATE INDEX matches_p1 ON matches (p1, created_at DESC);
CREATE INDEX matches_live ON matches (status, turn_deadline) WHERE status IN ('waiting','active');
CREATE INDEX matches_finished ON matches (finished_at) WHERE status = 'finished';
CREATE INDEX matches_tournament ON matches (tournament_id, round);
CREATE TABLE match_events (
  match_id uuid NOT NULL REFERENCES matches(id),
  seq int NOT NULL,
  data jsonb NOT NULL,
  auto boolean NOT NULL DEFAULT false,
  think_ms int,
  at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, seq)
);

CREATE TABLE queue (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mode text NOT NULL,
  stake int NOT NULL,
  rating int NOT NULL,
  device_id text NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  heartbeat_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE flags (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  other_id uuid REFERENCES users(id),
  match_id uuid REFERENCES matches(id),
  kind text NOT NULL,
  severity int NOT NULL CHECK (severity BETWEEN 1 AND 3),
  detail text NOT NULL,
  dedupe text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','dismissed','confirmed')),
  reviewed_by uuid REFERENCES users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX flags_status ON flags (status, severity DESC, id DESC);
CREATE TABLE audit_log (
  id bigserial PRIMARY KEY,
  admin_id uuid NOT NULL REFERENCES users(id),
  action text NOT NULL,
  target text,
  detail text,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER audit_append BEFORE UPDATE OR DELETE ON audit_log FOR EACH ROW EXECUTE FUNCTION append_only();
CREATE TABLE rate_limits (
  key text NOT NULL,
  bucket bigint NOT NULL,
  hits int NOT NULL DEFAULT 1,
  PRIMARY KEY (key, bucket)
);
