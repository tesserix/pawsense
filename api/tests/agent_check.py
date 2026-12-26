"""Exercise the actual ADK runner with an offline Solo transport."""
import asyncio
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
        assert headers["X-Agent-Version"] == "1.0.0"
        assert headers["Authorization"] == f"Bearer {grant}"
        assert body["response_format"]["json_schema"]["name"] == "pawsense_cues_india_v1"
        assert len(body["messages"][1]["content"]) == 6
        assert body["model"] == "vertex-chat"
        return {"choices": [{"finish_reason": "stop", "message": {"content": '{"cue":"play_bow"}'}}]}

    assert definition("dog").agent.metadata["product_id"] == "pawsense"
    assert definition("dog").agent.scopes == ("agentgateway/invoke",)
    original = AgentRunner.run
    with patch.object(AgentRunner, "run", autospec=True, side_effect=original) as runner:
        result = await classify("dog", frames, grant, owner, send)
    assert principal_here() is None
    assert result == "play_bow" and len(calls) == 1

    async def reply(content, finish="stop", refusal=None):
        async def respond(body, headers):
            return {"choices": [{"finish_reason": finish, "message": {
                "content": content, "refusal": refusal,
            }}]}
        return await classify("cat", frames, grant, owner, respond)

    assert await reply('{"cue":"unknown"}') == "unknown"
    assert await reply(" unknown\n") == "unknown"
    assert await reply('"retreat"', "STOP") == "retreat"
    assert await reply('```json\n{"cue":"upright_tail"}\n```') == "upright_tail"
    assert await reply([{"type": "text", "text": "retreat"}]) == "retreat"
    for args in [
        ("retreat or unknown",), ("play_bow",), ("retreat", "content_filter"),
        ('{"cue":"unknown","cue":"retreat"}',), ('{"cue":"retreat"',),
        ([{"type": "text", "text": "retreat"}, {"type": "text", "text": "unknown"}],),
        ('{"cue":"retreat"}', "length"),
        ('{"cue":"retreat"}', "stop", "blocked"),
        ("invalid",), (None,), ('{"cue":"play_bow"}',),
        ('{"cue":"happy"}',), ('{"cue":"unknown","extra":1}',),
    ]:
        try:
            await reply(*args)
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
