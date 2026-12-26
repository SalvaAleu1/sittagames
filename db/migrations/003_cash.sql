-- Cash at agent counters. Points, test money and real pounds are separate currencies and never mix.
ALTER TABLE accounts ADD COLUMN currency text NOT NULL DEFAULT 'points' CHECK (currency IN ('points','TEST','SSP'));
-- Money held as cash is a negative balance here (the business has it), so it can never pass zero.
ALTER TABLE accounts ADD CONSTRAINT accounts_cash_held CHECK (NOT (id LIKE 'agent:%' OR id LIKE 'hq:%') OR balance <= 0);
CREATE INDEX accounts_currency ON accounts (currency);
CREATE INDEX ledger_tx_created ON ledger_tx (created_at);
CREATE OR REPLACE FUNCTION ledger_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM ledger_entries e JOIN accounts a ON a.id=e.account_id WHERE e.tx_id = NEW.tx_id GROUP BY a.currency HAVING sum(e.amount) <> 0) THEN
    RAISE EXCEPTION 'ledger transaction % does not balance', NEW.tx_id;
  END IF;
  RETURN NULL;
END $$;
INSERT INTO accounts (id, currency, allow_negative)
  SELECT p || ':' || c || s, c, neg FROM (VALUES ('TEST'),('SSP')) x(c),
  (VALUES ('hq','',true),('capital','',false),('fees',':game',false),('fees',':withdraw',false),('spent','',true),('drawn','',true)) y(p,s,neg);

ALTER TABLE rooms ADD COLUMN currency text NOT NULL DEFAULT 'points' CHECK (currency IN ('points','TEST','SSP'));
ALTER TABLE matches ADD COLUMN currency text NOT NULL DEFAULT 'points' CHECK (currency IN ('points','TEST','SSP'));

CREATE TABLE cash_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  stage text NOT NULL DEFAULT 'TEST' CHECK (stage IN ('TEST','SSP')),
  open boolean NOT NULL DEFAULT false,
  licence_no text, licence_by text, licence_until date, live_at timestamptz, live_by uuid REFERENCES users(id),
  min_deposit int NOT NULL DEFAULT 1000 CHECK (min_deposit > 0),
  max_deposit int NOT NULL DEFAULT 500000 CHECK (max_deposit >= min_deposit),
  min_withdraw int NOT NULL DEFAULT 2000 CHECK (min_withdraw >= 10),
  min_stake int NOT NULL DEFAULT 500 CHECK (min_stake >= 10),
  max_stake int NOT NULL DEFAULT 100000 CHECK (max_stake >= min_stake),
  tax_percent int NOT NULL DEFAULT 34 CHECK (tax_percent BETWEEN 0 AND 100),
  CHECK (stage = 'TEST' OR (licence_no IS NOT NULL AND licence_by IS NOT NULL AND licence_until IS NOT NULL))
);
INSERT INTO cash_settings DEFAULT VALUES;

CREATE TABLE cash_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  full_name text NOT NULL,
  phone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  checked_by uuid REFERENCES users(id), checked_at timestamptz, id_type text, id_last4 text,
  day_limit int CHECK (day_limit > 0), day_limit_next int, day_limit_from timestamptz,
  break_until timestamptz
);
CREATE UNIQUE INDEX cash_profiles_phone ON cash_profiles (phone);

CREATE TABLE agents (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  full_name text NOT NULL,
  counter text NOT NULL,
  town text NOT NULL,
  address text NOT NULL,
  phone text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','removed')),
  status_reason text,
  cash_limit int NOT NULL CHECK (cash_limit > 0),
  added_by uuid NOT NULL REFERENCES users(id),
  added_at timestamptz NOT NULL DEFAULT now()
);
CREATE SEQUENCE receipt_no START 100001;
CREATE TABLE deposits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  currency text NOT NULL CHECK (currency IN ('TEST','SSP')),
  user_id uuid NOT NULL REFERENCES users(id),
  amount int NOT NULL CHECK (amount > 0),
  code text NOT NULL,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','paid','expired','cancelled','reversed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  agent_id uuid REFERENCES agents(user_id), receipt text UNIQUE, paid_at timestamptz,
  reversed_by uuid REFERENCES users(id), reversed_at timestamptz, reverse_reason text,
  CHECK (status NOT IN ('paid','reversed') OR (agent_id IS NOT NULL AND receipt IS NOT NULL AND paid_at IS NOT NULL))
);
CREATE UNIQUE INDEX deposits_code ON deposits (code) WHERE status = 'waiting';
CREATE INDEX deposits_user ON deposits (user_id, created_at DESC);
CREATE INDEX deposits_paid ON deposits (currency, paid_at) WHERE paid_at IS NOT NULL;
CREATE TABLE withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  currency text NOT NULL CHECK (currency IN ('TEST','SSP')),
  user_id uuid NOT NULL REFERENCES users(id),
  amount int NOT NULL CHECK (amount > 0),
  fee int NOT NULL CHECK (fee >= 0 AND fee < amount),
  code text NOT NULL,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','paid','expired','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  agent_id uuid REFERENCES agents(user_id), receipt text UNIQUE, paid_at timestamptz,
  CHECK (status <> 'paid' OR (agent_id IS NOT NULL AND receipt IS NOT NULL AND paid_at IS NOT NULL))
);
CREATE UNIQUE INDEX withdrawals_code ON withdrawals (code) WHERE status = 'waiting';
CREATE INDEX withdrawals_user ON withdrawals (user_id, created_at DESC);
CREATE INDEX withdrawals_paid ON withdrawals (currency, paid_at) WHERE paid_at IS NOT NULL;
CREATE INDEX withdrawals_waiting ON withdrawals (expires_at) WHERE status = 'waiting';

-- Cash moving between head office and a counter. One side records it, the other confirms it.
CREATE TABLE cash_moves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  currency text NOT NULL CHECK (currency IN ('TEST','SSP')),
  agent_id uuid NOT NULL REFERENCES agents(user_id),
  kind text NOT NULL CHECK (kind IN ('float','handover')),
  amount int NOT NULL CHECK (amount > 0),
  note text,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','confirmed','refused','cancelled')),
  receipt text UNIQUE,
  created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
  closed_by uuid REFERENCES users(id), closed_at timestamptz,
  one_sided boolean NOT NULL DEFAULT false, -- head office collecting from a suspended agent, who cannot confirm
  CHECK (status <> 'confirmed' OR (receipt IS NOT NULL AND closed_by IS NOT NULL AND (closed_by <> created_by OR one_sided)))
);
CREATE INDEX cash_moves_agent ON cash_moves (agent_id, created_at DESC);
CREATE INDEX cash_moves_waiting ON cash_moves (status) WHERE status = 'waiting';
CREATE TABLE cash_counts (
  id bigserial PRIMARY KEY,
  currency text NOT NULL CHECK (currency IN ('TEST','SSP')),
  agent_id uuid NOT NULL REFERENCES agents(user_id),
  expected bigint NOT NULL, counted bigint NOT NULL CHECK (counted >= 0), note text,
  at timestamptz NOT NULL DEFAULT now(),
  seen_by uuid REFERENCES users(id), seen_at timestamptz
);
CREATE INDEX cash_counts_agent ON cash_counts (agent_id, at DESC);
CREATE TABLE office_entries (
  id bigserial PRIMARY KEY,
  currency text NOT NULL CHECK (currency IN ('TEST','SSP')),
  kind text NOT NULL CHECK (kind IN ('capital-in','capital-out','tax','commission','expense','profit')),
  amount int NOT NULL CHECK (amount > 0),
  note text NOT NULL,
  by_user uuid NOT NULL REFERENCES users(id),
  at timestamptz NOT NULL DEFAULT now()
);
-- Finished records stay as they were. Only a deposit can change afterwards, once, to 'reversed'.
CREATE FUNCTION cash_record_locked() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION '% records cannot be deleted', TG_TABLE_NAME; END IF;
  IF OLD.status = 'waiting' THEN
    IF NEW.amount <> OLD.amount OR NEW.currency <> OLD.currency THEN RAISE EXCEPTION '% amounts cannot change', TG_TABLE_NAME; END IF;
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'deposits' AND OLD.status = 'paid' AND NEW.status = 'reversed'
     AND to_jsonb(NEW) - ARRAY['status','reversed_by','reversed_at','reverse_reason'] = to_jsonb(OLD) - ARRAY['status','reversed_by','reversed_at','reverse_reason'] THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'finished % records cannot change', TG_TABLE_NAME;
END $$;
CREATE TRIGGER deposits_locked BEFORE UPDATE OR DELETE ON deposits FOR EACH ROW EXECUTE FUNCTION cash_record_locked();
CREATE TRIGGER withdrawals_locked BEFORE UPDATE OR DELETE ON withdrawals FOR EACH ROW EXECUTE FUNCTION cash_record_locked();
CREATE TRIGGER cash_moves_locked BEFORE UPDATE OR DELETE ON cash_moves FOR EACH ROW EXECUTE FUNCTION cash_record_locked();
CREATE TRIGGER office_entries_append BEFORE UPDATE OR DELETE ON office_entries FOR EACH ROW EXECUTE FUNCTION append_only();
