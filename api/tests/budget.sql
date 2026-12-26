-- Run against disposable CI PostgreSQL. Rollback preserves all existing fixtures.
BEGIN;
CREATE ROLE budget_test NOLOGIN;
GRANT SELECT, INSERT, UPDATE ON accounts TO budget_test;
GRANT EXECUTE ON FUNCTION reserve_shared_budget(text) TO budget_test;
SET LOCAL ROLE budget_test;
SET LOCAL app.owner = 'budget-a';
INSERT INTO accounts(first_name) VALUES ('Test');
DO $$
BEGIN
  IF reserve_shared_budget('unsupported') OR reserve_shared_budget(NULL) THEN
    RAISE EXCEPTION 'unbounded route';
  END IF;
  IF has_table_privilege(current_user,'paid_usage','UPDATE') THEN
    RAISE EXCEPTION 'runtime can alter counters directly';
  END IF;
  FOR i IN 1..6 LOOP
    IF NOT reserve_shared_budget('observation') THEN RAISE EXCEPTION 'early cap'; END IF;
  END LOOP;
  PERFORM set_config('app.owner','budget-b',true);
  IF reserve_shared_budget('observation') THEN RAISE EXCEPTION 'shared burst bypass'; END IF;
  IF NOT reserve_shared_budget('chat') OR NOT reserve_shared_budget('places') THEN
    RAISE EXCEPTION 'counter crossed services';
  END IF;
END $$;
RESET ROLE;
UPDATE paid_usage SET minute_start = now() - interval '2 minutes', day_calls = 299
WHERE kind='observation';
SET LOCAL ROLE budget_test;
DO $$
BEGIN
  IF NOT reserve_shared_budget('observation') OR reserve_shared_budget('observation') THEN
    RAISE EXCEPTION 'daily cap';
  END IF;
END $$;
RESET ROLE;
UPDATE paid_usage SET day_start = (now() AT TIME ZONE 'UTC')::date - 1;
SET LOCAL ROLE budget_test;
DO $$
BEGIN
  IF NOT reserve_shared_budget('observation') THEN RAISE EXCEPTION 'day rollover'; END IF;
END $$;
ROLLBACK;
