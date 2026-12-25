BEGIN;
CREATE ROLE pawsense_test NOLOGIN;
GRANT SELECT, INSERT, UPDATE, DELETE ON pets TO pawsense_test;
SET LOCAL ROLE pawsense_test;
SET LOCAL app.owner = 'alice';
INSERT INTO pets (name,species) VALUES ('Pip','cat'),('Pip','dog');
DO $$
BEGIN
  IF (SELECT count(*) FROM pets) <> 2 THEN RAISE EXCEPTION 'missing second pet'; END IF;
  PERFORM set_config('app.owner','bob',true);
  IF EXISTS (SELECT FROM pets) THEN RAISE EXCEPTION 'cross-owner read'; END IF;
  UPDATE pets SET name = 'wrong';
  IF FOUND THEN RAISE EXCEPTION 'cross-owner edit'; END IF;
  DELETE FROM pets;
  IF FOUND THEN RAISE EXCEPTION 'cross-owner delete'; END IF;
  BEGIN
    INSERT INTO pets (owner_id,name,species) VALUES ('alice','Other','cat');
    RAISE EXCEPTION 'owner spoofing';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO pets (name,species) VALUES ('Pip','cat');
  PERFORM set_config('app.owner','',true);
  IF EXISTS (SELECT FROM pets) THEN RAISE EXCEPTION 'unset owner'; END IF;
END $$;
ROLLBACK;
