CREATE TABLE pets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL DEFAULT nullif(current_setting('app.owner', true), ''),
  name text NOT NULL,
  species text NOT NULL CHECK (species IN ('dog','cat'))
);
