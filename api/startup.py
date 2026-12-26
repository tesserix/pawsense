"""Read product credentials with the Fargate task identity before starting Axum."""
import json
import os
import sys
from urllib.parse import urlsplit

import boto3
import hvac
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


def configure():
    creds = boto3.Session().get_credentials().get_frozen_credentials()
    addr = os.environ["BAO_ADDR"]
    client = hvac.Client(url=addr, timeout=5, allow_redirects=False)
    client.auth.aws.iam_login(
        creds.access_key, creds.secret_key, session_token=creds.token,
        role="pawsense-production", header_value=urlsplit(addr).hostname,
        region="ap-south-1",
    )

    def read(name):
        result = client.secrets.kv.v2.read_secret_version(
            mount_point="kv", path="production/pawsense/" + name,
            raise_on_deleted_version=True,
        )
        return result["data"]["data"]["value"]

    response = requests.get(os.environ["COGNITO_ISSUER"] + "/.well-known/jwks.json",
                            timeout=5, allow_redirects=False)
    response.raise_for_status()
    os.environ.update(runtime_env(read, response.json()))


if __name__ == "__main__":
    try:
        configure()
    except Exception:
        sys.exit("PawSense startup configuration unavailable")
    os.execv("/usr/local/bin/pawsense", ["pawsense"])
