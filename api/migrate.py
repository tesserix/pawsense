"""Approved schema task. No HTTP listener and no migrations on API startup."""
import os
import sys
import psycopg
from psycopg import sql
from startup import database_url, secret


def install():
    host = os.environ["DB_HOST"]
    bootstrap, runtime = secret("bootstrap"), secret("database")
    with psycopg.connect(database_url(host, bootstrap), connect_timeout=10) as db:
        db.execute("SELECT pg_advisory_xact_lock(8713521)")
        if db.execute("SELECT to_regclass('public.accounts')").fetchone()[0] is None:
            db.execute(open("/001_pets.sql").read())
            db.execute(sql.SQL("CREATE ROLE pawsense_app LOGIN PASSWORD {}").format(sql.Literal(runtime["password"])))
            db.execute("GRANT SELECT,INSERT,UPDATE,DELETE ON pets TO pawsense_app")
            db.execute("GRANT SELECT,INSERT,UPDATE ON accounts TO pawsense_app")
        db.execute(open("/002_usernames.sql").read())
        db.execute(open("/003_birds.sql").read())
        db.execute(open("/004_care.sql").read())
        db.execute(open("/005_paid_usage.sql").read())
        db.execute("GRANT EXECUTE ON FUNCTION public.reserve_shared_budget(text) TO pawsense_app")
    with psycopg.connect(database_url(host, runtime), connect_timeout=10) as db:
        if db.execute("SELECT count(*) FROM pets").fetchone()[0] != 0:
            raise RuntimeError("Isolation failure")
        if not db.execute("SELECT row_security_active('pets') AND row_security_active('accounts')").fetchone()[0]:
            raise RuntimeError("Policies inactive")


try:
    install()
except Exception as error:
    sys.exit("Schema setup failed: " + type(error).__name__)
print("PawSense schema and runtime isolation verified")
