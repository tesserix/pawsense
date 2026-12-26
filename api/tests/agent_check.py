"""Exercise the actual ADK runner with an offline Solo transport."""
import asyncio
import json
from uuid import UUID, uuid4
from unittest.mock import patch

from tesserix_adk import AgentRunner
from tesserix_adk.core.identity import AuthMethod, current_principal, principal_here

from observation_agent import ObservationFailure, classify, definition


async def main():
    frames = ["test-frame"] * 6
    calls = []
    grant = str(uuid4())
    owner = str(uuid4())

    async def send(body, headers):
        calls.append(body)
        caller = current_principal()
        assert caller.tenant == owner and caller.subject == "pawsense-api"
        assert caller.method == AuthMethod.SERVICE_ACCOUNT
        assert caller.scopes == {"agentgateway/invoke"}
        assert owner not in str((body, headers))
        assert UUID(headers["X-Agent-Run-ID"]).version == 4
        assert headers["X-Agent-Run-ID"] == runner.call_args.kwargs["run_id"]
        assert runner.call_args.kwargs["tenant"] == owner
        assert headers["X-Product-ID"] == "pawsense"
        assert headers["X-Agent-ID"] == "pawsense-body-language"
        assert headers["X-Agent-Version"] == "2.0.0"
        assert headers["Authorization"] == f"Bearer {grant}"
        assert body["response_format"]["json_schema"]["name"] == "pawsense_dog_india_v2"
        assert len(body["messages"][1]["content"]) == 6
        assert body["model"] == "vertex-chat"
        return {"choices": [{"finish_reason": "stop", "message": {"content": '{"cue":"play_bow","frames":[1,3]}'}}]}

    assert definition("dog").agent.metadata["product_id"] == "pawsense"
    assert definition("dog").agent.scopes == ("agentgateway/invoke",)
    original = AgentRunner.run
    with patch.object(AgentRunner, "run", autospec=True, side_effect=original) as runner:
        result = await classify("dog", frames, grant, owner, send)
    assert principal_here() is None
    assert result == "play_bow" and len(calls) == 1

    async def reply(species, content, finish="stop", refusal=None):
        async def respond(body, headers):
            schema = body["response_format"]["json_schema"]
            assert schema["name"] == f"pawsense_{species}_india_v2"
            assert "diagnose" not in schema["schema"]["properties"]["cue"]["enum"]
            return {"choices": [{"finish_reason": finish, "message": {
                "content": content, "refusal": refusal,
            }}]}
        return await classify(species, frames, grant, owner, respond)

    for species, label in [("dog", "rolling"), ("cat", "kneading"), ("bird", "preening"),
                           ("bird", "breathing_concern"), ("dog", "collapse_concern")]:
        answer = json.dumps({"cue": label, "frames": [1, 4, 6]})
        assert await reply(species, answer) == label
        assert await reply(species, '{"cue":"unknown","frames":[]}') == "unknown"
    valid = '{"cue":"grooming","frames":[1,2]}'
    for args in [
        ("<reasoning>hidden</reasoning>" + valid,), (valid, "length"), (valid, "stop", "blocked"), (valid, "content_filter"),
        ("unknown",), (None,), ("invalid",), ('{"cue":"rolling","frames":[1,2]}',),
        ('{"cue":"unknown","cue":"grooming","frames":[1,2]}',),
        ('{"cue":"grooming","frames":[1,2],"drug":"x"}',),
        ('{"cue":"diagnose","frames":[1,2]}',), ('{"cue":"unknown","frames":[2]}',),
        *((json.dumps({"cue":"grooming", "frames": ids}),) for ids in
          [[], [2], [3,3], [4,2], [0,1], [1,7], [True,2], ["1",2]]),
    ]:
        try:
            await reply("cat", *args)
        except ObservationFailure as failure:
            assert failure.code in {12, 13, 14, 15, 16, 18}
            assert principal_here() is None
        else:
            raise AssertionError("accepted invalid observation")
    try:
        await classify("dog", frames[:5], grant, owner, send)
    except ValueError:
        pass
    else:
        raise AssertionError("accepted missing frames")
    print("ADK runner and scoped Solo request verified")


asyncio.run(main())
