import asyncio
import json
from uuid import uuid4
from vet_agent import consult, guidance, Decision


async def check():
    owner, token = str(uuid4()), str(uuid4())
    answers = [{"question":"start","text":"My dog is scratching"}]
    async def send(body, headers):
        assert headers["X-Agent-ID"] == "pawsense-vet-intake"
        assert owner not in str((headers,body))
        assert headers["Authorization"] == "Bearer " + token
        assert len(body["messages"][1]["content"]) == 1
        reply = {"topic":"skin","urgency":"appointment","question":"onset","photo":True}
        return {"choices":[{"finish_reason":"stop","message":{"content":json.dumps(reply)}}]}
    result = await consult("dog", answers, [], owner, token, send)
    assert result["question"] == "onset" and result["photo"]
    pack = {"entries":[{"topic":"skin", "topics":["skin"], "species":["dog"], "question":"skin",
                       "source":"AAHA", "url":"https://doi.org/10.5326/jaaha-ms-7396", "note":"Report changes."}]}
    async def grounded(body, headers):
        content = body["messages"][1]["content"]
        assert json.loads(content[0]["text"])["references"][0]["note"] == "Report changes."
        assert len(content) == 2
        reply = {"topic":"skin","urgency":"appointment","question":"finish","photo":False}
        return {"choices":[{"finish_reason":"stop","message":{"content":json.dumps(reply)}}]}
    result = await consult("dog", answers, ["image"], owner, token, grounded, pack)
    assert result["sources"][0]["source"] == "AAHA" and result["note"] == "Report changes."
    result = await consult("dog", answers + [{"question":"onset","text":"Yesterday"}], [], owner, token, send)
    assert result["question"] != "onset"
    for species, text in [("dog","He can't breathe"), ("bird","unable to perch"),
                          ("cat","straining to pee but nothing comes out")]:
        result = await consult(species, [{"question":"start","text":text}], [], owner, token, send)
        assert result["urgency"] == "emergency" and result["question"] == "finish"
    for topic in ["medication", "toxin", "breathing", "urinary"]:
        decision = Decision(topic=topic, urgency="appointment", question="skin", photo=True)
        result = guidance(decision, "cat", answers, False)
        assert result["question"] == "finish" and not result["photo"]
        assert result["urgency"] != "appointment"
    for extra in [{"dose":"2"}, {"topic":"give pills"}, {"question":"prescribe"}]:
        try:
            Decision.model_validate(dict({"topic":"skin","urgency":"appointment","question":"skin","photo":False}, **extra))
        except ValueError:
            continue
        raise AssertionError("accepted untrusted advice")


asyncio.run(check())
