from secrets import token_hex

from startup import runtime_env

keys = {"keys": [{"kid": "test"}]}
password = token_hex(16)
url = f"postgresql://pawsense_app:{password}@example.ap-south-1.rds.amazonaws.com/pawsense?sslmode=verify-full&sslrootcert=/etc/rds.pem"
for invalid in [url.replace("verify-full", "require"), url.replace("pawsense_app", "postgres"),
                url.replace("ap-south-1", "us-east-1"), url.replace("/pawsense?", "/other?")]:
    try:
        runtime_env(lambda name: invalid, keys)
    except ValueError:
        continue
    raise AssertionError("unsafe connection accepted")
assert runtime_env(lambda name: url if name.endswith("-url") else "test", keys)["DATABASE_URL"] == url

from startup import database_url
record = {"username": "pawsense_app", "password": password + "/suffix"}
assert database_url("pawsense-production.example.ap-south-1.rds.amazonaws.com",
                    record).startswith(f"postgresql://pawsense_app:{password}%2Fsuffix@")
try:
    database_url("not-rds.example", record)
except ValueError:
    pass
else:
    raise AssertionError("untrusted host")
