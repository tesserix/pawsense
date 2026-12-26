-- Existing owners opt in on their next account setup. Never publish a first name.
ALTER TABLE accounts
  ALTER COLUMN first_name DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS username text COLLATE "C"
    CHECK (username ~ '^[A-Za-z0-9][A-Za-z0-9_]{2,23}$');

-- Unique indexes cover all rows even under per-owner row security.
CREATE UNIQUE INDEX IF NOT EXISTS accounts_username_unique ON accounts (lower(username));

ALTER TABLE pets
  ADD COLUMN IF NOT EXISTS country varchar(2) CHECK (country ~ '^[A-Z]{2}$'),
  ADD COLUMN IF NOT EXISTS region text CHECK (region IS NULL OR country IS NOT NULL);
