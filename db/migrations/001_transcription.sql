CREATE TABLE IF NOT EXISTS extension_pair_codes (
  code_hash text PRIMARY KEY,
  user_id text NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

CREATE INDEX IF NOT EXISTS extension_pair_codes_user_created_idx
  ON extension_pair_codes (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS extension_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS extension_sessions_user_active_idx
  ON extension_sessions (user_id, expires_at)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS svaram_user_plans (
  user_id text PRIMARY KEY,
  plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS transcription_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  extension_session_id uuid NOT NULL REFERENCES extension_sessions(id),
  idempotency_key text NOT NULL,
  status text NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved', 'reconciled', 'failed')),
  reserved_seconds integer NOT NULL CHECK (reserved_seconds > 0),
  actual_seconds numeric(10, 3),
  deepgram_request_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  reconciled_at timestamptz,
  UNIQUE (user_id, idempotency_key),
  CHECK (actual_seconds IS NULL OR actual_seconds >= 0)
);

CREATE INDEX IF NOT EXISTS transcription_reservations_user_created_idx
  ON transcription_reservations (user_id, created_at DESC);
