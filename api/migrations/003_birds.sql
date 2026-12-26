-- Runs in the installer's transaction. Keep the old check until the new one validates.
SET LOCAL lock_timeout = '5s';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'public.pets'::regclass AND conname = 'pets_species_v2') THEN
    ALTER TABLE public.pets ADD CONSTRAINT pets_species_v2 CHECK (species IN ('dog','cat','bird'));
    ALTER TABLE public.pets DROP CONSTRAINT pets_species_check;
  END IF;
END $$;
