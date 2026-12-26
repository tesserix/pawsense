BEGIN;
CREATE ROLE care_test NOLOGIN;
GRANT SELECT,INSERT,UPDATE ON accounts TO care_test;
SET LOCAL ROLE care_test;
SET LOCAL app.owner = 'care-test';
INSERT INTO accounts(first_name) VALUES ('Test');
DO $$
BEGIN
  FOR i IN 1..24 LOOP
    IF NOT reserve_care('chat') THEN RAISE EXCEPTION 'chat rejected'; END IF;
  END LOOP;
  IF reserve_care('chat') THEN RAISE EXCEPTION 'chat cap'; END IF;
  FOR i IN 1..12 LOOP
    IF NOT reserve_care('places') THEN RAISE EXCEPTION 'search rejected'; END IF;
  END LOOP;
  IF reserve_care('places') THEN RAISE EXCEPTION 'search cap'; END IF;
  PERFORM set_config('app.owner','other',true);
  IF reserve_care('places') THEN RAISE EXCEPTION 'wrong owner'; END IF;
END $$;
ROLLBACK;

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

BEGIN;
CREATE ROLE pawsense_quota_test NOLOGIN;
GRANT SELECT,INSERT,UPDATE ON accounts TO pawsense_quota_test;
SET LOCAL ROLE pawsense_quota_test;
SET LOCAL app.owner = 'alice';
INSERT INTO accounts(first_name) VALUES ('Alex');
DO $$
BEGIN
  FOR i IN 1..6 LOOP
    IF NOT reserve_observation() THEN RAISE EXCEPTION 'quota prematurely exhausted'; END IF;
  END LOOP;
  IF reserve_observation() THEN RAISE EXCEPTION 'exceeded account quota'; END IF;
  PERFORM set_config('app.owner','bob',true);
  IF reserve_observation() THEN RAISE EXCEPTION 'missing account accepted'; END IF;
  INSERT INTO accounts(first_name) VALUES ('Lee');
  IF NOT reserve_observation() THEN RAISE EXCEPTION 'quota leaked across accounts'; END IF;
  PERFORM set_config('app.owner','alice',true);
  UPDATE accounts SET observation_window = now() - interval '61 minutes';
  IF NOT reserve_observation() THEN RAISE EXCEPTION 'quota did not reset'; END IF;
END $$;
ROLLBACK;
