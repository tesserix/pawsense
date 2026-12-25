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
