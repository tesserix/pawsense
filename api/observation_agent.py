"""One bounded Tesserix ADK invocation over private stdin. No HTTP listener."""
import asyncio
import json
import sys
from pathlib import Path
from uuid import UUID, uuid4

import requests
from pydantic import BaseModel, ConfigDict, model_validator
from tesserix_adk import Agent, AgentRunner
from tesserix_adk.core.identity import AuthMethod, Principal, principal_scope
from tesserix_adk.core import (
    AgentDefinition, BudgetLimits, Capability, ModelCapabilities, ModelRequest, ModelResponse, Owner,
)

PRODUCT = "pawsense"
INVOKE = "agentgateway/invoke"
ENDPOINT = "https://agentgateway.tesserix.app/v1/chat/completions"
SKILLS = json.loads(Path(__file__).with_name("pawsense-v2.json").read_text())


class Cue(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    cue: str
    frames: list[int]

    @model_validator(mode="after")
    def check_evidence(self):
        if self.cue == "unknown":
            if self.frames:
                raise ValueError("Abstention cannot claim evidence")
        elif (not 2 <= len(self.frames) <= 6 or self.frames != sorted(set(self.frames))
              or self.frames[0] < 1 or self.frames[-1] > 6):
            raise ValueError("Expected distinct chronological frame references")
        return self


def unique_fields(pairs):
    if len(dict(pairs)) != len(pairs):
        raise ValueError("Duplicate observation fields")
    return dict(pairs)


def veterinary_payload(content):
    """Discard one complete Solo reasoning prefix. Never extract arbitrary JSON."""
    if not isinstance(content, str):
        return content
    text = content.strip()
    opening, closing = "<reasoning>", "</reasoning>"
    if not text.startswith(opening):
        return content
    if text.count(opening) != 1 or text.count(closing) != 1:
        raise ValueError("Invalid veterinary envelope")
    return text.partition(closing)[2].strip()


def parse_cue(content, output_type=Cue):
    """Accept only a complete response with evidence, never prose."""
    if isinstance(content, list):
        part, = content
        if part.get("type") != "text" or set(part) != {"type", "text"}:
            raise ValueError("Unexpected content part")
        content = part["text"]
    if not isinstance(content, str) or not content.strip():
        raise ValueError("Missing cue")
    text = content.strip()
    lines = text.splitlines()
    if lines[0] in ("```json", "```") and lines[-1] == "```":
        text = "\n".join(lines[1:-1]).strip()
    return output_type.model_validate(json.loads(text, object_pairs_hook=unique_fields))


class ObservationFailure(Exception):
    """Fixed exit codes cross the private pipe boundary without provider data."""

    def __init__(self, code):
        self.code = code


def definition(species):
    if species not in SKILLS:
        raise ValueError("Unsupported species")
    return AgentDefinition.declared(
        agent=Agent(
            name="pawsense-body-language", version="2.0.0", model="vertex-chat",
            instructions=SKILLS[species]["prompt"], output_type=Cue,
            scopes=(INVOKE,),
            budget=BudgetLimits(max_model_calls=1, max_iterations=1, max_seconds=19),
            metadata={"species": species, "product_id": PRODUCT, "capability": "vision", "context_kind": "structured"},
        ),
        owner=Owner(team=PRODUCT, service="pawsense-api", contact="https://github.com/tesserix/pawsense/issues"),
        evaluation_suite="api/tests/agent_check.py", known_tools=(),
    )


async def post(body, headers):
    def invoke():
        response = requests.post(ENDPOINT, headers=headers, json=body, timeout=(2, 17), allow_redirects=False)
        if response.status_code != 200:
            raise RuntimeError("Gateway unavailable")
        return response.json()
    return await asyncio.to_thread(invoke)


class SoloVision:
    name = "solo-agentgateway"
    capabilities = ModelCapabilities(vision=True, structured_output=True, context_window_tokens=32768)

    def __init__(self, agent, frames, token, send, run_id, schema, text=None):
        self.schema, self.text = schema, text
        self.run_id = run_id
        self.agent, self.frames, self.token, self.send = agent, frames, token, send
        self.used = False
        self.failure_code = 10

    def count_tokens(self, messages):
        # Conservative admission estimate for text plus six bounded thumbnails.
        return sum(len(m.model_dump_json().encode()) for m in messages) + 1024 * len(self.frames) + len((self.text or "").encode())

    async def stream(self, request: ModelRequest):
        self.capabilities.require(Capability.STREAMING, provider=self.name, model=request.model)
        raise RuntimeError("Streaming is disabled")

    async def complete(self, request: ModelRequest) -> ModelResponse:
        if self.used or request.model != self.agent.model or request.tools:
            raise ValueError("Unexpected model call")
        self.used = True
        headers = {
            "Authorization": "Bearer " + self.token,
            "X-Product-ID": PRODUCT, "X-Agent-ID": self.agent.name,
            "X-Agent-Version": self.agent.version, "X-Agent-Run-ID": self.run_id,
        }
        body = {
            "model": self.agent.model, "max_tokens": 128, "temperature": 0,
            "messages": [
                {"role": "system", "content": self.agent.instructions},
                {"role": "user", "content": [
                    {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + frame}}
                    for frame in self.frames
                ]},
            ],
            "response_format": {
                "type": "json_schema", "json_schema": self.schema,
            },
        }
        if self.text:
            body["messages"][1]["content"].insert(0, {"type":"text", "text":self.text})
        result = await self.send(body, headers)
        self.failure_code = 11
        choice, = result["choices"]
        message = choice["message"]
        if message.get("refusal") or message.get("tool_calls") or message.get("function_call"):
            self.failure_code = 12
            raise ValueError("Unexpected response")
        if choice.get("finish_reason") not in ("stop", "STOP"):
            self.failure_code = 13 if choice.get("finish_reason") == "length" else 14
            raise ValueError("Incomplete observation")
        content = message.get("content")
        self.failure_code = 15 if not content else 16
        if self.agent.name == "pawsense-vet-intake" and self.agent.version == "2.0.0":
            content = veterinary_payload(content)
        cue = parse_cue(content, self.agent.output_type)
        self.failure_code = 17
        return ModelResponse(content=cue.model_dump_json())


async def run_skill(declared, schema, frames, token, owner, send, text=None):
    # Rust supplies the authenticated account ID and a fresh service grant.
    # The account stays inside ADK. Only the random run ID crosses into Solo.
    principal = Principal(
        subject=declared.owner.service, tenant=str(UUID(owner)),
        scopes=frozenset({INVOKE}), method=AuthMethod.SERVICE_ACCOUNT,
    )
    run_id = str(uuid4())
    provider = SoloVision(declared.agent, frames, token, send, run_id, schema, text)
    try:
        with principal_scope(principal):
            run = await AgentRunner(provider=provider).run(
                declared, "Review the approved input.", tenant=principal.tenant, run_id=run_id,
            )
        if not isinstance(run.output, declared.agent.output_type):
            raise RuntimeError("No validated result")
        return run.output
    except Exception as error:
        raise ObservationFailure(provider.failure_code) from error


async def classify(species, frames, token, owner, send=post):
    if len(frames) != 6 or not token:
        raise ValueError("Missing frames or authorization")
    declared = definition(species)
    schema = SKILLS[species]["output"]
    result = await run_skill(declared, schema, frames, token, owner, send)
    if result.cue not in schema["schema"]["properties"]["cue"]["enum"]:
        raise ObservationFailure(18)
    return result.cue


if __name__ == "__main__":
    try:
        payload = json.load(sys.stdin)
        label = asyncio.run(classify(**payload))
        print(json.dumps({"cue": label}))
    except ObservationFailure as error:
        sys.exit(error.code)
    except Exception:
        sys.exit(1)
