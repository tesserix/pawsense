from startup import runtime_env

keys = {"keys": [{"kid": "test"}]}
url = "postgresql://pawsense_app@example.ap-south-1.rds.amazonaws.com/pawsense?sslmode=verify-full&sslrootcert=/etc/rds.pem"
for invalid in [url.replace("verify-full", "require"), url.replace("pawsense_app", "postgres"),
                url.replace("ap-south-1", "us-east-1"), url.replace("/pawsense?", "/other?")]:
    try:
        runtime_env(lambda name: invalid, keys)
    except ValueError:
        continue
    raise AssertionError("unsafe connection accepted")
assert runtime_env(lambda name: url if name.endswith("-url") else "test", keys)["DATABASE_URL"] == url
