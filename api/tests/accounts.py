"""Hosted smoke test against the CI-only database and an ephemeral Cognito-style signer."""
from concurrent.futures import ThreadPoolExecutor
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
            assert res.status == (200 if expected in ("claim", "first") else expected), (res.status, expected)
            return json.loads(res.read() or "null")
    except urllib.error.HTTPError as exc:
        if expected == "first" and exc.code == 403:
            return None
        if expected == "claim" and exc.code == 409:
            return "taken"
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
    def claim(user, name, expected=200):
        return request(user, "PUT", route="account", data={"username": name}, expected=expected)

    for invalid in ("  ", "ab", "_sammy", "a b", "a"*25, "Sammy!", "sámmy"):
        claim(alice, invalid, 422)
    request(alice, "PUT", route="account", data={"first_name": "Alex"}, expected=422)
    assert claim(alice, " Sammy ") == {"username": "Sammy"}
    claim(alice, "Sammy")
    claim(bob, "sammy", 409)
    assert request(bob, route="account", expected=204) is None
    claim(bob, "Lee_2")
    claim(bob, "Lee_3", 403)
    assert request(bob, route="account") == {"username": "Lee_2"}
    assert request(alice, route="account") == {"username": "Sammy"}
    with ThreadPoolExecutor(max_workers=2) as workers:
        claims = list(workers.map(lambda n: claim(token(), n, "claim"), ["RaceMe", "raceme"]))
        assert claims.count("taken") == 1
    dog = {"name": "Pip", "species": "dog", "breed": "Golden Retriever", "country": "AU", "region": "Victoria"}
    for invalid in ({"country": "ZZ"}, {"region": "California"}, {"country": None}, {"breed": "x"*101}):
        request(alice, "POST", data={**dog, **invalid}, expected=422)
    cat = {"name": "Pip", "species": "cat", "color": "mint", "favorite": "Window naps",
           "characteristics": "Curious, Gentle", "birth_date": "2020-02-29"}
    request(alice, "POST", data={**cat, "color": "invalid"}, expected=422)
    request(alice, "POST", data={**cat, "birth_date": "2021-02-29"}, expected=422)
    request(alice, "POST", data={**cat, "photo": "file:///private"}, expected=422)
    first = request(alice, "POST", data=dog)
    assert all(first[k] == v for k, v in dog.items())
    claim(alice, "Sammy_2", 403)
    claim(alice, "sammy", 403)
    assert request(alice, route="account") == {"username": "Sammy"}
    claim(token(), "Sammy", 409)
    same_owner = token()
    def attempt(name):
        return claim(same_owner, name, "first")
    with ThreadPoolExecutor(max_workers=2) as workers:
        competing = list(workers.map(attempt, ["PawsOne", "PawsTwo"]))
    assert competing.count(None) == 1
    assert request(same_owner, route="account") in competing
    assert request(alice) == [first]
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
    bird = request(alice, "POST", data={"name": "Pico", "species": "bird", "breed": "Cockatiel"})
    assert bird["species"] == "bird" and request(bob) == []
    request(bob, "DELETE", "/" + bird["id"], expected=404)
    request(alice, "POST", data={"name": "Other", "species": "unsupported"}, expected=422)
    route = "pets/" + second["id"] + "/observations"
    invalid = {"consent": True, "processing": "india-v1", "duration_ms": 30001, "frames": []}
    request("", "POST", route=route, data=invalid, expected=401)
    request(bob, "POST", route=route, data=invalid, expected=404)
    request(alice, "POST", route=route, data=invalid, expected=422)
    request(alice, "POST", route=route, data={**invalid, "duration_ms": 5000, "consent": False}, expected=422)
    request(alice, "POST", route=route, data={**invalid, "duration_ms": 5000, "frames": ["invalid"]*6}, expected=422)
    request(alice, "POST", route=route, data={**invalid, "processing": "global"}, expected=422)
    chat = "pets/" + bird["id"] + "/vet-chat"
    turn = {"consent": True, "answers": [{"question":"start","text":"My bird looks tired"}]}
    request(bob, "POST", route=chat, data=turn, expected=404)
    for changes in ({"consent":False}, {"answers":[]}, {"photo":"invalid"}, {"species":"dog"}):
        request(alice, "POST", route=chat, data={**turn, **changes}, expected=422)
    # The CI database is local to this job. Exhaust the shared cap before any network call.
    def admin_sql(statement):
        return subprocess.check_output(
            ["psql", "-h", "localhost", "-U", "postgres", "-v", "ON_ERROR_STOP=1",
             "-At", "-c", statement], text=True).strip()
    assert admin_sql("SELECT count(*) FROM paid_usage") == "0"
    admin_sql("INSERT INTO paid_usage VALUES ('chat',date_trunc('minute',now()),1,"
              "(now() AT TIME ZONE 'UTC')::date,1500)")
    request(alice, "POST", route=chat, data=turn, expected=429)
    assert admin_sql("SELECT sum(chat_calls) FROM accounts") == "0"
    assert admin_sql("SELECT day_calls FROM paid_usage WHERE kind='chat'") == "1500"
    # Independent transactions race for the last two slots of a UTC day.
    admin_sql("INSERT INTO paid_usage VALUES ('places',date_trunc('minute',now()),1,"
              "(now() AT TIME ZONE 'UTC')::date,598)")
    with ThreadPoolExecutor(max_workers=6) as workers:
        winners = list(workers.map(lambda _: admin_sql("SELECT reserve_shared_budget('places')"), range(8)))
    assert winners.count("t") == 2 and winners.count("f") == 6
    request("", "POST", route="vets", data={"area":"Melbourne"}, expected=401)
    for bad in ({}, {"lat":91,"lng":0}, {"area":" "}, {"lat":0,"lng":0,"area":"X"}):
        request(alice, "POST", route="vets", data=bad, expected=422)
finally:
    server.terminate()
    server.wait(timeout=10)
