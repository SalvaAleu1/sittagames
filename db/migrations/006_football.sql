-- Football: squads read from Wikipedia, games between two phones, cups for 4 or 8 players, and saved competitions against the computer.
CREATE TABLE squads (
  team text PRIMARY KEY,
  players jsonb NOT NULL DEFAULT '[]',
  page text NOT NULL,
  revision bigint,
  edited_at timestamptz,
  updated_at timestamptz,
  tried_at timestamptz,
  problem text
);
CREATE TABLE football_cups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host uuid NOT NULL REFERENCES users(id),
  competition text NOT NULL,
  size int NOT NULL CHECK (size IN (4,8)),
  half int NOT NULL CHECK (half BETWEEN 1 AND 6),
  private boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','running','finished','cancelled')),
  winner uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE TABLE football_cup_players (
  cup_id uuid NOT NULL REFERENCES football_cups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  team text NOT NULL,
  slot int,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cup_id, user_id),
  UNIQUE (cup_id, team)
);
CREATE TABLE football_games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cup_id uuid REFERENCES football_cups(id) ON DELETE CASCADE,
  round int, slot int,
  home uuid NOT NULL REFERENCES users(id),
  away uuid REFERENCES users(id),
  home_team text NOT NULL, away_team text,
  home_form text NOT NULL DEFAULT '4-3-3', away_form text NOT NULL DEFAULT '4-3-3',
  home_line jsonb, away_line jsonb,
  half int NOT NULL CHECK (half BETWEEN 1 AND 6),
  knockout boolean NOT NULL DEFAULT false,
  private boolean NOT NULL DEFAULT false,
  seed int,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','ready','live','done','void')),
  home_seen timestamptz, away_seen timestamptz,
  home_goals int, away_goals int, pens jsonb, goals jsonb, stats jsonb, winner int CHECK (winner IN (0,1)),
  end_reason text,
  created_at timestamptz NOT NULL DEFAULT now(), started_at timestamptz, reported_at timestamptz, finished_at timestamptz,
  UNIQUE (cup_id, round, slot),
  CHECK (home <> away)
);
CREATE INDEX football_open ON football_games (created_at) WHERE status = 'open' AND NOT private;
CREATE INDEX football_home ON football_games (home, status);
CREATE INDEX football_away ON football_games (away, status);
CREATE INDEX football_done ON football_games (finished_at) WHERE status = 'done';
CREATE TABLE football_reports (
  game_id uuid NOT NULL REFERENCES football_games(id) ON DELETE CASCADE,
  seat int NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (game_id, seat)
);
CREATE TABLE football_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  competition text NOT NULL,
  team text NOT NULL,
  state jsonb NOT NULL,
  done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX football_campaigns_user ON football_campaigns (user_id, updated_at DESC);
