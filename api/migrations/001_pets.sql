CREATE TABLE pets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL DEFAULT nullif(current_setting('app.owner', true), ''),
  name text NOT NULL,
  species text NOT NULL CHECK (species IN ('dog','cat'))
);

ALTER TABLE pets ADD COLUMN breed text, ADD COLUMN birth_date date,
  ADD COLUMN routines text, ADD COLUMN characteristics text,
  ADD COLUMN favorite varchar(160),
  ADD COLUMN color text CHECK (color IN ('rose','honey','mint','sky','lilac')),
  ADD CONSTRAINT valid_name CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  ADD CONSTRAINT owner_pet UNIQUE (owner_id, id);

ALTER TABLE pets ENABLE ROW LEVEL SECURITY;
ALTER TABLE pets FORCE ROW LEVEL SECURITY;
CREATE POLICY only_owner ON pets
  USING (owner_id = nullif(current_setting('app.owner', true), ''))
  WITH CHECK (owner_id = nullif(current_setting('app.owner', true), ''));

CREATE TABLE accounts (
  owner_id text PRIMARY KEY DEFAULT nullif(current_setting('app.owner', true), ''),
  first_name text NOT NULL CHECK (length(btrim(first_name)) BETWEEN 1 AND 50)
);

ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY own_account ON accounts
  USING (owner_id = nullif(current_setting('app.owner', true), ''))
  WITH CHECK (owner_id = nullif(current_setting('app.owner', true), ''));

ALTER TABLE accounts
  ADD COLUMN observation_window timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN observation_count smallint NOT NULL DEFAULT 0 CHECK (observation_count BETWEEN 0 AND 6);

-- One atomic reservation per paid request. RLS binds the row to the verified owner.
CREATE FUNCTION reserve_observation() RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
  UPDATE accounts SET
    observation_count = CASE WHEN observation_window <= now() - interval '1 hour'
      THEN 1 ELSE observation_count + 1 END,
    observation_window = CASE WHEN observation_window <= now() - interval '1 hour'
      THEN now() ELSE observation_window END
    WHERE owner_id = current_setting('app.owner', true)
      AND (observation_count < 6 OR observation_window <= now() - interval '1 hour');
  RETURN FOUND;
END $$;
