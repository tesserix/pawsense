import json
from pathlib import Path
from urllib.parse import urlsplit

root = Path(__file__).resolve().parents[1]
pack = json.loads((root / "references/library.json").read_text())
contract = json.loads((root / "pawsense-vet-v2.json").read_text())
topics = contract["output"]["schema"]["properties"]["topic"]["enum"]
assert pack["version"] == 1
for species in ("dog","cat","bird"):
    for topic in set(topics) - {"unrelated", "ear"}:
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

import sys
import io
import hashlib
sys.path.insert(0, str(root))
from reference_library import retrieve, select_entries, context

raw = (root / "references/library.json").read_bytes()
digest = hashlib.sha256(raw).hexdigest()
class Store:
    def list_objects_v2(self, **kwargs):
        self.prefix = kwargs["Prefix"]
        return {"Contents":[{"Key":kwargs["Prefix"]+"library.json"}]}

    def get_object(self, **kwargs):
        assert kwargs["Key"] == self.prefix+"library.json"
        return {"Body":io.BytesIO(raw)}

assert retrieve(Store(),digest) == pack
try:
    retrieve(Store(),"0"*64)
except ValueError:
    pass
else:
    raise AssertionError("accepted unpinned source")
assert "Miller" in select_entries(pack,"dog","skin")[0]["source"]
assert "Taylor" in select_entries(pack,"cat","urinary")[0]["source"]
assert not select_entries(pack,"dog","feathers")
assert not select_entries(pack,"bird","unrelated")
assert context(pack,"cat","ate paracetamol")[0]["review"] == "human_exposure"
assert context(pack,"dog","itchy ear")[0]["topic"] == "skin"

assert "Miller" in select_entries(pack,"dog","ear")[0]["source"]
assert not select_entries(pack,"bird","ear")
assert context(pack,"dog","itchy ear, no new medicines")[0]["topic"] == "skin"
assert not context(pack,"dog","two years old")
