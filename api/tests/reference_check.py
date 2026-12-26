import json
from pathlib import Path
from urllib.parse import urlsplit

root = Path(__file__).resolve().parents[1]
pack = json.loads((root / "references/library.json").read_text())
contract = json.loads((root / "pawsense-vet.json").read_text())
topics = contract["output"]["schema"]["properties"]["topic"]["enum"]
assert pack["version"] == 1
for species in ("dog","cat","bird"):
    for topic in set(topics) - {"unrelated"}:
        entries = [e for e in pack["entries"] if species in e["species"] and topic in e["topics"]]
        if topic == "feathers" and species != "bird":
            assert not entries, "Feather guidance must be bird-only"
        else:
            assert entries, (species, topic)
for entry in pack["entries"]:
    assert entry["note"] and entry["source"] and entry["question"]
    link = urlsplit(entry["url"])
    assert link.scheme == "https" and link.hostname in {
        "doi.org","www.fda.gov","www.avma.org","vcahospitals.com","wsava.org","www.vet.cornell.edu","www.rspca.org.uk"
    }
    assert entry["question"] in contract["output"]["schema"]["properties"]["question"]["enum"]
    assert all(unit not in entry["note"].lower() for unit in ("mg/kg"," mg"," ml","twice daily"))
print(len(pack["entries"]), "reference entries checked")
