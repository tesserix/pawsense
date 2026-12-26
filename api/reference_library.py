"""Load one integrity-pinned, publisher-reviewed data release using the ECS task role."""
import hashlib
import json
from pathlib import Path
import re

ACCOUNT = "838547582458"
BUCKET = f"pawsense-production-vet-{ACCOUNT}-ap-south-1"
MAX_BYTES = 65000
TERMS = {
    "medication": r"medicin|drug|medication|dose|antibiotic|tablet|pill",
    "urinary": r"urin|pee|litter",
    "skin": r"itch|scratch|\bears?\b|rash|skin|fur",
    "digestive": r"vomit|diarr|stool|poop|nause",
    "feathers": r"feather|plucking|preen",
    "breathing": r"breath|wheez|cough",
    "eye": r"\beye|squint",
    "injury": r"wound|injur|bite|bleed",
    "mobility": r"limp|pain|walk|jump|leg",
    "appetite": r"appetite|food|eat|drink",
    "behaviour": r"behavio|hid[ei]|aggress|stress",
}


def retrieve(client, digest):
    if not re.fullmatch("[0-9a-f]{64}", digest):
        raise ValueError("Invalid release")
    prefix = f"references/{digest}/"
    key = prefix + "library.json"
    scope = dict(Bucket=BUCKET, ExpectedBucketOwner=ACCOUNT)
    listing = client.list_objects_v2(**scope, Prefix=prefix, MaxKeys=2)
    if not any(item["Key"] == key for item in listing.get("Contents", [])):
        raise ValueError("Missing reference release")
    stream = client.get_object(**scope, Key=key)["Body"]
    try:
        data = stream.read(MAX_BYTES+1)
    finally:
        stream.close()
    if len(data) > MAX_BYTES or hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("Invalid reference release")
    pack = json.loads(data)
    if pack["version"] != 1 or not pack["entries"]:
        raise ValueError("Invalid reference format")
    return pack


def load_library():
    import boto3
    from botocore.config import Config
    digest = Path("/library.sha256").read_text().strip()
    client = boto3.client("s3", region_name="ap-south-1", config=Config(
        connect_timeout=2, read_timeout=3, retries={"total_max_attempts":2}))
    return retrieve(client, digest)


def select_entries(pack, species, topic):
    if topic == "ear":
        if species == "bird":
            return []
        topic = "skin"
    return [e for e in pack.get("entries", []) if species in e["species"] and topic in e["topics"]][:2]


def context(pack, species, text):
    for entry in pack.get("entries", []):
        classes = entry.get("medicines", {})
        for category, names in classes.items():
            if any(re.search(r"\b" + re.escape(name) + r"\b", text, re.I) for name in names):
                return [{"topic":"medication", "review":category,
                         "note":"Check possible exposure urgently. Never recommend a dose."}]
    text = re.sub(r"\bno (?:new )?(?:medicines?|medications?|drugs?)\b", "", text, flags=re.I)
    for topic, pattern in TERMS.items():
        if re.search(pattern, text, re.I):
            return [{"topic":topic, "note":e["note"], "clarify":e["question"]}
                    for e in select_entries(pack,species,topic)]
    return []
