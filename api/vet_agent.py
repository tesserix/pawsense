"""Stateless veterinary intake. Only reviewed copy leaves the decision layer."""
import asyncio
import json
import re
import sys
from pathlib import Path
from reference_library import context, select_entries

from clinical_signs import ear_summary, explanations, supported
from pydantic import BaseModel, Field, ConfigDict, model_validator
from observation_agent import (
    Agent, AgentDefinition, BudgetLimits, Owner, PRODUCT, INVOKE, SKILLS,
    ObservationFailure, post, run_skill,
)

CONTRACT = json.loads(Path(__file__).with_name("pawsense-vet-v2.json").read_text())
FIELDS = CONTRACT["output"]["schema"]["properties"]
DANGER = re.compile(
    r"can(?:not|'t) (?:breathe|pee|urinate|stand)|struggl\w* to breathe|breathing (?:hard|trouble|difficulty)|"
    r"difficulty breathing|open.mouth breathing|gasping|collaps|seizure|unresponsive|"
    r"poison|overdose|heavy bleeding|bleeding heavily|unable to (?:perch|urinate|pee|breathe)|"
    r"straining to (?:pee|urinate)|blue gums|pale gums|hit by a car|swallowed (?:a )?battery|"
    r"retching.{0,40}(?:bloated|swollen)|tail bobbing", re.I)

QUESTIONS = {
    "ear": "Is it one ear or both? Have you noticed head shaking, smell or discharge, or did it start after a walk?",
    "onset": "When did it start, and is it getting better or worse?",
    "severity": "How often does this happen? Is your pet alert and breathing comfortably between episodes?",
    "intake": "What has changed in eating, drinking or energy today?",
    "exposure": "Any new food, plants, chemicals, medicines or objects your pet might have reached?",
    "skin": "Which area is affected? Do you see redness, discharge or broken skin?",
    "stool": "How many episodes have there been, and have you noticed blood or black stool?",
    "urine": "When did your pet last pass a normal amount of urine?",
    "movement": "Can your pet move normally and bear weight without help?",
    "bird": "Is your bird perching and eating normally? Have the droppings changed?",
    "context": "What happens just before and after this behaviour?",
    "medicines": "What medicines or existing conditions should the vet know about?",
}

# Possible explanations, a practical action, and a reason to escalate.
GUIDANCE = {
    "ear": ("An irritated ear canal can cause scratching. A vet needs to look inside to distinguish inflammation from a trapped object.",
            "Keep the ear dry. Avoid drops, cleaning and cotton buds. Ask your vet to check the canal and eardrum with an otoscope.",
            "Seek urgent care for severe pain or swelling. A head tilt or loss of balance needs emergency assessment."),
    "skin": ("Itching can accompany irritation, parasites or an ear problem. An exam helps distinguish them.",
             "Note the affected area and recent changes in food or grooming. Avoid putting drops or creams on it.",
             "Seek prompt care for sores, discharge, swelling or persistent scratching."),
    "digestive": ("Digestive signs can follow a diet change, but obstruction or illness can look similar.",
                  "Record episodes, food changes and whether water stays down. Avoid home remedies.",
                  "Repeated vomiting, blood, a swollen belly or marked weakness needs urgent care."),
    "breathing": ("Changes in breathing can become serious quickly.", "Keep handling to a minimum.", "Breathing effort or discoloured gums is an emergency."),
    "urinary": ("Straining may be hard to distinguish from constipation. A urinary blockage can be life-threatening.",
                "Tell the clinic when you last saw normal urine.", "Little or no urine despite attempts is an emergency."),
    "mobility": ("Pain or injury can change how a pet moves.", "Restrict jumping and avoid testing or stretching the limb.",
                 "Inability to stand, severe pain or major trauma needs emergency care."),
    "eye": ("Squinting or discharge can follow irritation or injury.", "Avoid rubbing the eye or applying drops.",
            "Sudden vision loss, trauma or a bulging eye needs emergency care."),
    "injury": ("A small wound can hide deeper damage.", "Keep your pet quiet and avoid probing the area.",
               "Heavy bleeding, major trauma or weakness needs emergency care."),
    "appetite": ("Reduced appetite can reflect discomfort or illness.", "Record the last normal meal and changes in water intake or droppings.",
                 "Weakness or breathing changes need urgent care. Birds can deteriorate quickly."),
    "behaviour": ("Changes in routine, stress or pain can affect behaviour.", "Give your pet space and note triggers. Avoid punishment.",
                  "Seek prompt help for sudden changes or signs of pain."),
    "feathers": ("Changes in feather care may reflect irritation or illness.", "Note changes in perching, droppings and appetite for an avian vet.",
                 "Breathing effort or inability to perch needs emergency care."),
    "medication": ("Medication safety depends on species, weight, other medicines and an examination.",
                   "Call the prescribing vet with the package name, strength and timing. Do not change a prescription yourself.",
                   "For an accidental dose or possible poisoning, call an emergency vet immediately."),
    "toxin": ("Possible poisoning requires immediate professional advice.", "Take the packaging if safe. Do not induce vomiting.",
              "Do not wait for symptoms."),
    "other": ("The information here cannot establish a cause.", "Note timing and changes in normal activity for your vet.",
              "Seek urgent care for worsening signs or marked weakness."),
    "unrelated": ("I can help prepare a veterinary consultation.", "Start again with a concern about this pet.", ""),
}

class Possibility(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    cause: str
    evidence: str = Field(min_length=2, max_length=70)

    @model_validator(mode="after")
    def allowed(self):
        if self.cause not in FIELDS["possibilities"]["items"]["properties"]["cause"]["enum"]:
            raise ValueError("Unknown explanation")
        return self


class Decision(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    topic: str
    urgency: str
    question: str
    photo: bool
    possibilities: list[Possibility] = Field(max_length=3)

    @model_validator(mode="after")
    def known_fields(self):
        for key in ("topic", "urgency", "question"):
            if getattr(self, key) not in FIELDS[key]["enum"]:
                raise ValueError("Unsupported intake decision")
        return self


def guidance(decision, species, answers, has_photo):
    topic, urgency, question = decision.topic, decision.urgency, decision.question
    if topic == "feathers" and species != "bird":
        topic = "other"
    if topic == "skin" and species != "bird" and supported(r"\bears?\b", "", answers):
        topic = "ear"
    if topic == "ear" and species == "bird":
        topic, question = "other", "finish"
    if topic == "ear" and question == "skin":
        question = "ear"
    reasons = explanations(decision, species, answers) if topic == decision.topic else {}
    if topic in ("toxin", "breathing") or reasons.keys() & {"obstruction", "urinary_blockage"}:
        urgency = "emergency"
    elif urgency == "appointment" and (topic not in ("skin","behaviour","unrelated") or species == "bird"):
        urgency = "same_day"
    if (urgency == "emergency" or "ear_foreign_body" in reasons or topic in ("medication","urinary","unrelated")
            or len(answers) >= 4 or question in {a["question"] for a in answers}
            or (question == "bird" and species != "bird")):
        question = "finish"
    explanation, action, warning = GUIDANCE[topic]
    if reasons and urgency != "emergency":
        explanation = "\n\n".join(reasons.values())
    if topic == "ear" and urgency != "emergency":
        explanation = ear_summary(answers) + explanation
    if urgency == "emergency":
        explanation = "These signs may be serious. Call an emergency veterinarian now."
        if topic == "urinary":
            explanation = "Trying to urinate with little or no output can signal a life-threatening blockage. Call an emergency vet now."
        elif "obstruction" in reasons:
            explanation = reasons["obstruction"] + " Call an emergency vet now."
        if topic != "toxin":
            action, warning = "Minimize handling and arrange immediate transport.", "Do not wait for another reply or photo."
    elif species == "bird":
        action += " Contact an avian vet today."
    discussion = {
        "skin": "Ask whether itch relief or parasite control is appropriate after examination.",
        "digestive": "Ask whether veterinary anti-nausea treatment is appropriate after the cause is checked.",
        "mobility": "Ask your vet about species-appropriate pain relief after an examination.",
    }.get(topic, "") if urgency != "emergency" and species != "bird" else ""
    return dict(urgency=urgency, question=question, prompt=QUESTIONS.get(question, ""),
                photo=decision.photo and not has_photo and question != "finish" and topic in ("ear","skin","eye","injury","feathers"),
                explanation=explanation, action=action, warning=warning, discussion=discussion)


async def consult(species, answers, frames, owner, token, send=post, pack=None):
    if species not in SKILLS or not token or len(frames) > 1 or not 1 <= len(answers) <= 4:
        raise ValueError("Invalid intake")
    if any(a["question"] not in QUESTIONS.keys() | {"start"} for a in answers):
        raise ValueError("Invalid question")
    if supported(r"head tilt|tilt(?:ing|ed)? (?:his |her |its |the )?head|loss of balance|losing balance|falling over",
                 "", answers):
        return guidance(Decision(topic="other", urgency="emergency", question="finish", photo=False, possibilities=[]),
                        species, answers, False)
    if any(DANGER.search(a["text"].replace("’", "'")) for a in answers):
        return guidance(Decision(topic="other", urgency="emergency", question="finish", photo=False, possibilities=[]),
                        species, answers, False)
    declared = AgentDefinition.declared(
        agent=Agent(name="pawsense-vet-intake", version="2.0.0", model="vertex-chat",
                    instructions=CONTRACT["prompt"], output_type=Decision, scopes=(INVOKE,),
                    budget=BudgetLimits(max_model_calls=1, max_iterations=1, max_seconds=19),
                    metadata={"product_id": PRODUCT,"capability":"vision","context_kind":"structured"}),
        owner=Owner(team=PRODUCT, service="pawsense-api", contact="https://github.com/tesserix/pawsense/issues"),
        evaluation_suite="api/tests/vet_check.py", known_tools=(),
    )
    pack = pack or {}
    history = " ".join(a["text"] for a in answers)
    refs = context(pack, species, history)
    if (refs and refs[0].get("review") == "human_exposure"
            and re.search(r"ate|swallowed|licked|gave|ingested|took|eaten", history, re.I)):
        return guidance(Decision(topic="toxin", urgency="emergency", question="finish", photo=False, possibilities=[]),
                        species, answers, False)
    text = json.dumps({"species":species,"answers":answers,"references":refs}, ensure_ascii=False)
    decision = await run_skill(declared, CONTRACT["output"], frames, token, owner, send, text)
    result = guidance(decision, species, answers, bool(frames))
    entries = select_entries(pack, species, decision.topic)
    if entries and result["urgency"] != "emergency":
        result["note"] = entries[0]["note"]
        result["sources"] = [{"source":e["source"],"url":e["url"]} for e in entries]
    return result


if __name__ == "__main__":
    try:
        print(json.dumps(asyncio.run(consult(**json.load(sys.stdin)))))
    except ObservationFailure as error:
        sys.exit(error.code)
    except Exception:
        sys.exit(1)
