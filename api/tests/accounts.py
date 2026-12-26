"""Hosted smoke test against the CI-only database and an ephemeral Cognito-style signer."""
import json
import os
import subprocess
import time
import urllib.error
import urllib.request
import uuid

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
jwk = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key()))
jwk.update(kid="ci", alg="RS256", use="sig")
issuer = "https://example.invalid/pawsense"
client = "test-client"


def token(**changes):
    claims = dict(sub=str(uuid.uuid4()), iss=issuer, client_id=client,
                  token_use="access", scope="openid", exp=int(time.time()) + 300)
    return jwt.encode({**claims, **changes}, key, algorithm="RS256", headers={"kid": "ci"})


def request(bearer, method="GET", suffix="", data=None, expected=200, route="pets"):
    req = urllib.request.Request(
        "http://127.0.0.1:8080/v1/" + route + suffix,
        data=json.dumps(data).encode() if data is not None else None,
        headers={"Authorization": "Bearer " + bearer, "Content-Type": "application/json"},
        method=method,
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as res:
            assert res.status == expected, (res.status, expected)
            return json.loads(res.read() or "null")
    except urllib.error.HTTPError as exc:
        assert exc.code == expected, (exc.code, expected)


server = subprocess.Popen(["target/debug/pawsense"], env={
    **os.environ, "COGNITO_ISSUER": issuer, "COGNITO_CLIENT_ID": client,
    "COGNITO_JWKS": json.dumps({"keys": [jwk]}),
})
try:
    for _ in range(60):
        try:
            urllib.request.urlopen("http://127.0.0.1:8080/health", timeout=1).close()
            break
        except OSError:
            time.sleep(0.25)
    for bad in ["", token(exp=1), token(scope="notopenid"), token(client_id="other"), token(iss="other"), token(token_use="id")]:
        request(bad, expected=401)
    alice, bob = token(), token()
    request(alice, route="account", expected=204)
    request(alice, "PUT", route="account", data={"first_name": "  "}, expected=422)
    request(alice, "PUT", route="account", data={"first_name": "Alex", "email": "x"}, expected=422)
    request(alice, "PUT", route="account", data={"first_name": " Alex "})
    assert request(alice, route="account") == {"first_name": "Alex"}
    request(bob, route="account", expected=204)
    request(bob, "PUT", route="account", data={"first_name": "Lee"})
    assert request(alice, route="account") == {"first_name": "Alex"}
    dog = {"name": "Pip", "species": "dog"}
    cat = {"name": "Pip", "species": "cat", "color": "mint", "favorite": "Window naps",
           "characteristics": "Curious, Gentle", "birth_date": "2020-02-29"}
    request(alice, "POST", data={**cat, "color": "invalid"}, expected=422)
    request(alice, "POST", data={**cat, "birth_date": "2021-02-29"}, expected=422)
    request(alice, "POST", data={**cat, "photo": "file:///private"}, expected=422)
    first = request(alice, "POST", data=dog)
    second = request(alice, "POST", data=cat)
    assert all(second[k] == v for k, v in cat.items())
    assert len(request(alice)) == 2 and first["id"] != second["id"]
    assert request(bob) == []
    path = "/" + first["id"]
    request(bob, "PUT", path, cat, 404)
    request(bob, "DELETE", path, expected=404)
    request(bob, "POST", data={**cat, "owner_id": "alice"}, expected=422)
    assert request(alice, "PUT", path, {**dog, "name": "Pep"})["name"] == "Pep"
    request(alice, "DELETE", path, expected=204)
    assert request(alice) == [second]
    route = "pets/" + second["id"] + "/observations"
    invalid = {"consent": True, "processing": "india-v1", "duration_ms": 30001, "frames": []}
    request("", "POST", route=route, data=invalid, expected=401)
    request(bob, "POST", route=route, data=invalid, expected=404)
    request(alice, "POST", route=route, data=invalid, expected=422)
    request(alice, "POST", route=route, data={**invalid, "duration_ms": 5000, "consent": False}, expected=422)
    request(alice, "POST", route=route, data={**invalid, "duration_ms": 5000, "frames": ["invalid"]*6}, expected=422)
    request(alice, "POST", route=route, data={**invalid, "processing": "global"}, expected=422)
finally:
    server.terminate()
    server.wait(timeout=10)
