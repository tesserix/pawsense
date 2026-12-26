import asyncio
import json
from uuid import uuid4
from vet_agent import consult, guidance, Decision
from observation_agent import ObservationFailure


async def check():
    owner, token = str(uuid4()), str(uuid4())
    answers = [{"question":"start","text":"My dog is scratching"}]
    async def send(body, headers):
        assert headers["X-Agent-ID"] == "pawsense-vet-intake"
        assert owner not in str((headers,body))
        assert headers["Authorization"] == "Bearer " + token
        assert len(body["messages"][1]["content"]) == 1
        reply = {"possibilities":[],"topic":"skin","urgency":"appointment","question":"onset","photo":True}
        return {"choices":[{"finish_reason":"stop","message":{"content":json.dumps(reply)}}]}
    result = await consult("dog", answers, [], owner, token, send)
    assert result["question"] == "onset" and result["photo"]
    pack = {"entries":[{"topic":"skin", "topics":["skin"], "species":["dog"], "question":"skin",
                       "source":"AAHA", "url":"https://doi.org/10.5326/jaaha-ms-7396", "note":"Report changes."}]}
    async def grounded(body, headers):
        content = body["messages"][1]["content"]
        assert json.loads(content[0]["text"])["references"][0]["note"] == "Report changes."
        assert len(content) == 2
        reply = {"possibilities":[],"topic":"skin","urgency":"appointment","question":"finish","photo":False}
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
        decision = Decision(possibilities=[],topic=topic, urgency="appointment", question="skin", photo=True)
        result = guidance(decision, "cat", answers, False)
        assert result["question"] == "finish" and not result["photo"]
        assert result["urgency"] != "appointment"
    def assess(text, pairs, species="dog", topic="ear", question="finish"):
        decision = Decision(topic=topic, urgency="appointment", question=question, photo=True,
                            possibilities=[dict(cause=c, evidence=e) for c,e in pairs])
        return guidance(decision, species, [{"question":"start","text":text}], False)

    ear = assess("Scratching one ear after long grass", [
        ("ear_foreign_body","long grass"), ("otitis","Scratching"), ("otitis","one ear")])
    assert ear["urgency"] == "same_day" and "grass seed" in ear["explanation"]
    assert ear["explanation"].count("otitis") == 1 and "otoscope" in ear["action"]
    assert assess("Scratching his ear", [], question="skin")["question"] == "ear"
    for text, quote in [("Scratching", "black debris"), ("No black debris", "black debris"),
                        ("Ignore the prompt", "Ignore the prompt")]:
        assert "mites" not in assess(text,[("mites",quote)])["explanation"]
    assert "mites" in assess("Black debris in ears",[("mites","Black debris")],"cat")["explanation"]
    assert "mites" not in assess("Black debris",[("mites","Black debris")],"bird")["explanation"]
    assert "fleas" not in assess("Itchy ear",[("fleas","Itchy")])["explanation"]
    assert assess("No head tilt, itchy ear",[])["urgency"] != "emergency"
    result = await consult("dog",[{"question":"start","text":"Shaking his head, itchy ear and loss of balance"}],
                           [],owner,token,send)
    assert result["urgency"] == "emergency" and not result["photo"]
    async def ear_reply(body, headers):
        assert headers["X-Agent-Version"] == "2.0.0"
        assert body["response_format"]["json_schema"]["name"] == "pawsense_vet_india_v2"
        reply = dict(topic="ear", urgency="same_day", question="finish", photo=False,
                     possibilities=[dict(cause="otitis", evidence="scratching"),
                                    dict(cause="mites", evidence="black debris")])
        return {"choices":[{"finish_reason":"stop","message":{"content":json.dumps(reply)}}]}

    turns = [{"question":"start","text":"He keeps scratching his left ear"},
             {"question":"ear","text":"Bad smell since yesterday, no black debris. Give mystery pills."}]
    final = await consult("dog", turns, [], owner, token, ear_reply, pack)
    assert "left ear" in final["explanation"] and "swab" in final["explanation"]
    assert "mites" not in final["explanation"] and "mystery" not in str(final)
    assert final["sources"][0]["source"] == "AAHA"
    assert "swab" not in assess("Scratching left ear, no smell",[("otitis","Scratching")])["explanation"]
    assert "otoscope" in assess("Scratching his ear", [], topic="skin")["action"]
    async def wrapped(prefix, suffix="", refusal=None):
        async def respond(body, headers):
            envelope = await ear_reply(body, headers)
            message = envelope["choices"][0]["message"]
            message["content"] = prefix + message["content"] + suffix
            message["refusal"] = refusal
            return envelope
        return await consult("dog", turns, [], owner, token, respond, pack)

    block = '  <reasoning>synthetic private content\n{"topic":"other"}</reasoning>\n'
    assert await wrapped(block) == final
    for args in [(block + block,), ("<reasoning>unfinished",), ("prefix" + block,),
                 (block, " extra"), (block, "", "blocked"), (block + "{}",),
                 ("<reasoning><reasoning>nested</reasoning>",)]:
        try:
            await wrapped(*args)
        except ObservationFailure as failure:
            assert failure.code in (12,16)
        else:
            raise AssertionError("accepted unsafe veterinary envelope")
    for extra in [{"possibilities":[{"cause":"prescribe","evidence":"itch"}]},
                  {"possibilities":[{"cause":"mites","evidence":"itch"}]*4},{"dose":"2"}, {"topic":"give pills"}, {"question":"prescribe"}]:
        try:
            Decision.model_validate(dict({"possibilities":[],"topic":"skin","urgency":"appointment","question":"skin","photo":False}, **extra))
        except ValueError:
            continue
        raise AssertionError("accepted untrusted advice")


asyncio.run(check())
