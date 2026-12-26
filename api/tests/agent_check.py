"""Exercise the actual ADK runner with an offline Solo transport."""
import asyncio
import json

from observation_agent import classify, definition


async def main():
    frames = ["test-frame"] * 6
    calls = []

    async def send(body, headers):
        calls.append(body)
        assert headers["X-Product-ID"] == "pawsense"
        assert headers["X-Agent-ID"] == "pawsense-body-language"
        assert headers["X-Agent-Version"] == "1.0.0"
        assert headers["Authorization"] == "Bearer fixture"
        assert body["response_format"]["json_schema"]["name"] == "pawsense_cues_india_v1"
        assert len(body["messages"][1]["content"]) == 6
        assert body["model"] == "vertex-chat"
        return {"choices": [{"finish_reason": "stop", "message": {"content": '{"cue":"play_bow"}'}}]}

    assert definition("dog").agent.metadata["product_id"] == "pawsense"
    result = await classify("dog", frames, "fixture", send)
    assert result == "play_bow" and len(calls) == 1

    async def refused(body, headers):
        return {"choices": [{"finish_reason": "length", "message": {"content": '{"cue":"retreat"}'}}]}

    assert await classify("cat", frames, "fixture", refused) == "unknown"
    try:
        await classify("dog", frames[:5], "fixture", send)
    except ValueError:
        pass
    else:
        raise AssertionError("accepted missing frames")
    print("ADK runner and scoped Solo request verified")


asyncio.run(main())
