-- Two to four players per match, and scheduled games ("rooms") that can run many rounds.
CREATE TABLE rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host uuid NOT NULL REFERENCES users(id),
  mode text NOT NULL CHECK (mode IN ('quick','classic')),
  seats int NOT NULL CHECK (seats BETWEEN 2 AND 4),
  min_players int NOT NULL CHECK (min_players BETWEEN 2 AND seats),
  stake int NOT NULL CHECK (stake >= 0),
  private boolean NOT NULL DEFAULT false,
  starts_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','playing','closed')),
  round int NOT NULL DEFAULT 0,
  kickoff_at timestamptz,
  match_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);
CREATE INDEX rooms_board ON rooms (starts_at, id) WHERE status = 'open' AND NOT private;
CREATE INDEX rooms_live ON rooms (status) WHERE status <> 'closed';
CREATE INDEX rooms_host ON rooms (host) WHERE status <> 'closed';
CREATE TABLE room_members (
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ready boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);
CREATE INDEX room_members_user ON room_members (user_id);

CREATE TABLE match_players (
  match_id uuid NOT NULL REFERENCES matches(id),
  seat int NOT NULL CHECK (seat BETWEEN 0 AND 3),
  user_id uuid NOT NULL REFERENCES users(id),
  seen_at timestamptz NOT NULL DEFAULT now(),
  out_at timestamptz,
  rating int,
  delta int,
  PRIMARY KEY (match_id, seat),
  UNIQUE (match_id, user_id)
);
CREATE INDEX match_players_user ON match_players (user_id, match_id);
INSERT INTO match_players (match_id, seat, user_id, seen_at, rating, delta)
  SELECT id, 0, p0, seen0, rating0, delta0 FROM matches UNION ALL
  SELECT id, 1, p1, seen1, rating1, delta1 FROM matches WHERE p1 IS NOT NULL;

-- Players now live in match_players. The old columns stay for history and are no longer written.
ALTER TABLE matches ALTER COLUMN p0 DROP NOT NULL;
ALTER TABLE matches ADD COLUMN rated boolean NOT NULL DEFAULT false;
ALTER TABLE matches ADD COLUMN room_id uuid REFERENCES rooms(id);
UPDATE matches SET rated = true WHERE kind IN ('ranked','tournament');
ALTER TABLE matches DROP CONSTRAINT matches_kind_check;
ALTER TABLE matches ADD CONSTRAINT matches_kind_check CHECK (kind IN ('ranked','friend','tournament','room'));
ALTER TABLE matches DROP CONSTRAINT matches_winner_seat_check;
ALTER TABLE matches ADD CONSTRAINT matches_winner_seat_check CHECK (winner_seat BETWEEN 0 AND 3);
CREATE INDEX matches_room ON matches (room_id, round);
CREATE INDEX matches_rated_recent ON matches (created_at) WHERE rated;
