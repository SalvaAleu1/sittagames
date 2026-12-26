-- Stakes for football, two-step login, support contacts, backups and the go-live checklist.
ALTER TABLE football_games ADD COLUMN stake int NOT NULL DEFAULT 0 CHECK (stake >= 0), ADD COLUMN currency text NOT NULL DEFAULT 'points' CHECK (currency IN ('points','TEST','SSP')),
  ADD COLUMN fee int NOT NULL DEFAULT 0, ADD COLUMN strict boolean NOT NULL DEFAULT false;
ALTER TABLE football_cups ADD COLUMN stake int NOT NULL DEFAULT 0 CHECK (stake >= 0), ADD COLUMN currency text NOT NULL DEFAULT 'points' CHECK (currency IN ('points','TEST','SSP')), ADD COLUMN fee int NOT NULL DEFAULT 0;
ALTER TABLE football_reports ADD COLUMN speed jsonb;
-- What each phone pressed, written down by the server as it passes by. A strict game is settled from this and nothing else.
CREATE TABLE football_inputs (
  game_id uuid NOT NULL REFERENCES football_games(id) ON DELETE CASCADE,
  seat int NOT NULL, start int NOT NULL, len int NOT NULL CHECK (len > 0), data text NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (game_id, seat, start)
);
ALTER TABLE cash_settings ADD COLUMN football boolean NOT NULL DEFAULT false, ADD COLUMN support_phone text, ADD COLUMN support_whatsapp text, ADD COLUMN support_email text, ADD COLUMN hosting_paid boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN totp_secret text, ADD COLUMN totp_on boolean NOT NULL DEFAULT false, ADD COLUMN totp_step bigint NOT NULL DEFAULT 0;
CREATE TABLE backups (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), by_user uuid REFERENCES users(id), rows int NOT NULL, bytes int NOT NULL);
