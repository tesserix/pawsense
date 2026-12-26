SET LOCAL lock_timeout = '5s';
ALTER TABLE accounts
  ADD COLUMN IF NOT EXISTS chat_start timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS chat_calls smallint NOT NULL DEFAULT 0 CHECK (chat_calls BETWEEN 0 AND 24),
  ADD COLUMN IF NOT EXISTS places_start timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS places_calls smallint NOT NULL DEFAULT 0 CHECK (places_calls BETWEEN 0 AND 12);

CREATE OR REPLACE FUNCTION reserve_care(kind text) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE cutoff timestamptz := now() - interval '1 hour';
BEGIN
  IF kind = 'chat' THEN
    UPDATE accounts SET chat_calls = CASE WHEN chat_start <= cutoff THEN 1 ELSE chat_calls+1 END,
      chat_start = CASE WHEN chat_start <= cutoff THEN now() ELSE chat_start END
      WHERE owner_id = current_setting('app.owner', true) AND (chat_calls < 24 OR chat_start <= cutoff);
  ELSIF kind = 'places' THEN
    UPDATE accounts SET places_calls = CASE WHEN places_start <= cutoff THEN 1 ELSE places_calls+1 END,
      places_start = CASE WHEN places_start <= cutoff THEN now() ELSE places_start END
      WHERE owner_id = current_setting('app.owner', true) AND (places_calls < 12 OR places_start <= cutoff);
  ELSE
    RETURN false;
  END IF;
  RETURN FOUND;
END $$;
