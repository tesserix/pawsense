-- One row per operation across all ECS tasks. No user data or expiry job.
SET LOCAL lock_timeout = '5s';
CREATE TABLE IF NOT EXISTS public.paid_usage (
  kind text PRIMARY KEY CHECK (kind IN ('observation','chat','places')),
  minute_start timestamptz NOT NULL,
  minute_calls integer NOT NULL CHECK (minute_calls > 0),
  day_start date NOT NULL,
  day_calls integer NOT NULL CHECK (day_calls > 0)
);

CREATE OR REPLACE FUNCTION public.reserve_shared_budget(operation text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  minute_limit integer;
  day_limit integer;
  bucket timestamptz := date_trunc('minute', statement_timestamp());
  today date := (bucket AT TIME ZONE 'UTC')::date;
BEGIN
  SELECT per_minute, per_day INTO minute_limit, day_limit
    FROM (VALUES ('observation',6,300), ('chat',24,1500), ('places',12,600))
    AS policy(kind,per_minute,per_day) WHERE kind = operation;
  IF NOT FOUND THEN RETURN false; END IF;

  INSERT INTO public.paid_usage AS counter(kind,minute_start,minute_calls,day_start,day_calls)
  VALUES (operation,bucket,1,today,1)
  ON CONFLICT (kind) DO UPDATE SET
    minute_calls = CASE WHEN counter.minute_start < bucket THEN 1 ELSE counter.minute_calls+1 END,
    minute_start = greatest(counter.minute_start,bucket),
    day_calls = CASE WHEN counter.day_start < today THEN 1 ELSE counter.day_calls+1 END,
    day_start = greatest(counter.day_start,today)
  WHERE (counter.minute_start < bucket OR counter.minute_calls < minute_limit)
    AND (counter.day_start < today OR counter.day_calls < day_limit);
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.reserve_shared_budget(text) FROM PUBLIC;
