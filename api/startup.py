"""Read product credentials with the Fargate task identity before starting Axum."""
import json
import os
import sys
from urllib.parse import urlsplit

import boto3
from urllib.parse import quote
import re
import requests


def runtime_env(read, keys):
    database = read("pawsense-database-url")
    url = urlsplit(database)
    if (url.scheme != "postgresql" or url.username != "pawsense_app" or
            not url.hostname.endswith(".ap-south-1.rds.amazonaws.com") or
            url.path != "/pawsense" or url.port not in (None, 5432) or
            url.query != "sslmode=verify-full&sslrootcert=/etc/rds.pem"):
        raise ValueError("Invalid database configuration")
    if not keys.get("keys"):
        raise ValueError("Missing signing keys")
    return {
        "DATABASE_URL": database, "COGNITO_JWKS": json.dumps(keys),
        "PAWSENSE_GATEWAY_CLIENT": read("pawsense-gateway-client"),
        "PAWSENSE_GATEWAY_SECRET": read("pawsense-gateway-secret"),
    }


def database_url(host, record):
    if not re.fullmatch(r"pawsense-production[.][a-z0-9]+[.]ap-south-1[.]rds[.]amazonaws[.]com", host):
        raise ValueError("Unexpected database endpoint")
    password = quote(record["password"], safe="")
    return f"postgresql://{record['username']}:{password}@{host}/pawsense?sslmode=verify-full&sslrootcert=/etc/rds.pem"


def secret(name):
    sm = boto3.client("secretsmanager", region_name="ap-south-1")
    return json.loads(sm.get_secret_value(SecretId="pawsense/production/pawsense-" + name)["SecretString"])


def configure():
    from reference_library import load_library
    try:
        os.environ["PAWSENSE_REFERENCES"] = json.dumps(load_library(), ensure_ascii=False)
        print("Verified veterinary references from S3", file=sys.stderr, flush=True)
    except Exception as error:
        print("Veterinary references unavailable", type(error).__name__, file=sys.stderr, flush=True)
    grant = secret("solo")
    try:
        os.environ["PAWSENSE_PLACES"] = secret("places")["key"]
    except Exception:
        print("Clinic search unavailable", file=sys.stderr)
    values = {
        "pawsense-database-url": database_url(os.environ["DB_HOST"], secret("database")),
        "pawsense-gateway-client": grant["client"],
        "pawsense-gateway-secret": grant["secret"],
    }
    response = requests.get(os.environ["COGNITO_ISSUER"] + "/.well-known/jwks.json",
                            timeout=5, allow_redirects=False)
    response.raise_for_status()
    os.environ.update(runtime_env(values.__getitem__, response.json()))


if __name__ == "__main__":
    try:
        configure()
    except Exception:
        sys.exit("PawSense startup configuration unavailable")
    os.execv("/usr/local/bin/pawsense", ["pawsense"])
