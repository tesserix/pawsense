CREATE TABLE pets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL DEFAULT nullif(current_setting('app.owner', true), ''),
  name text NOT NULL,
  species text NOT NULL CHECK (species IN ('dog','cat'))
);

ALTER TABLE pets ADD COLUMN breed text, ADD COLUMN birth_date date,
  ADD COLUMN routines text, ADD COLUMN characteristics text,
  ADD CONSTRAINT valid_name CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  ADD CONSTRAINT owner_pet UNIQUE (owner_id, id);

ALTER TABLE pets ENABLE ROW LEVEL SECURITY;
ALTER TABLE pets FORCE ROW LEVEL SECURITY;
CREATE POLICY only_owner ON pets
  USING (owner_id = nullif(current_setting('app.owner', true), ''))
  WITH CHECK (owner_id = nullif(current_setting('app.owner', true), ''));
