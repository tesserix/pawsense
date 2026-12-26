"""Constrain model suggestions to owner-reported signs. Never display model or owner quotes."""
import re

# Topic, supporting signs, explanation. More specific findings take precedence.
LINKS = {
    "otitis": ("ear", [
        (r"smell|odou?r|discharge|pus|wax", "Odour or discharge can accompany outer ear inflammation (otitis externa). A swab can help distinguish yeast from bacteria."),
        (r"itch|scratch|shak|rub|red|sore|pain", "Scratching, discomfort or head shaking can reflect an inflamed ear canal (otitis externa), even if the outer flap looks normal.")]),
    "ear_foreign_body": ("ear", [
        (r"grass|seed|foxtail|field|sudden|after (?:a )?walk", "A grass seed or other object can lodge deep in the canal, especially when one ear suddenly bothers a pet after a walk.")]),
    "mites": ("ear", [
        (r"black|dark|coffee|crumb|mite", "Dark, crumbly debris can occur with ear mites. Wax and infection can look similar, so a microscope check helps.")]),
    "allergy": ("ear skin", [
        (r"paws?|lick|both|recurr|again|season|repeat|allerg", "Allergy becomes more plausible with repeated flare-ups, both ears affected or itchy paws. It can also trigger secondary infection."),
        (r"itch|scratch", "Allergy can cause itch. Whether it comes back or also affects the paws helps distinguish it from local irritation.")]),
    "fleas": ("skin", [(r"itch|scratch|fleas?|tail", "Flea bites can cause intense itching, especially near the base of the tail. Fleas can be hard to spot.")]),
    "skin_infection": ("skin", [(r"red|crust|ooz|smell|pus|sores?", "Inflamed or crusted skin can develop a secondary infection. A skin sample can help identify yeast or bacteria.")]),
    "diet_change": ("digestive", [(r"new food|switch|changed|treat|scrap|diet", "A recent food change can upset digestion. The timing of the first episode relative to the new food matters.")]),
    "gastroenteritis": ("digestive", [(r"vomit|diarr|loose|stool|threw up", "Stomach or intestinal inflammation can cause vomiting or loose stools. Water intake and episode frequency help assess dehydration.")]),
    "obstruction": ("digestive", [(r"swallow|toy|sock|string|foreign|plastic|bone", "A swallowed object can block the gut. A vet may need imaging to check for a blockage.")]),
    "cystitis": ("urinary", [(r"urin|pee|litter|strain", "Bladder inflammation can cause repeated trips to urinate. A blockage can look similar and needs immediate care.")]),
    "urinary_blockage": ("urinary", [(r"strain|drops|unable|nothing|little", "Passing little or no urine despite trying can indicate a blockage.")]),
    "strain": ("mobility", [(r"limp|jump|run|slip|leg", "A muscle or tendon strain can cause limping after activity. An exam helps rule out a fracture or ligament injury.")]),
    "joint_pain": ("mobility", [(r"stiff|stairs|jump|limp|rising", "Stiffness or reluctance to jump can reflect joint pain. Note whether movement changes after rest.")]),
    "corneal_injury": ("eye", [(r"squint|closed|scratch|pawing|rub", "A scratch on the clear surface of the eye can make it painful to open. A vet can check with a dye test.")]),
    "conjunctivitis": ("eye", [(r"red|discharge|watery|tears", "Irritation of the eye lining can cause redness or discharge. An exam helps exclude a painful corneal injury.")]),
    "stress": ("behaviour feathers", [(r"move|new|hid|noise|routine|pluck", "A change in surroundings can trigger stress. Sudden behaviour changes also warrant a check for pain.")]),
    "pain": ("behaviour appetite mobility injury", [(r"pain|hurt|yel|growl|hid|limp|guard|touch", "Avoiding touch or moving differently can be a sign of pain. Let the vet examine the area without testing it at home.")]),
    "feather_damage": ("feathers", [(r"pluck|feather|bald", "Damaged feathers may reflect irritation or self-plucking. An avian vet can check skin health and nutrition before assuming stress.")]),
    "respiratory_illness": ("breathing", [(r"breath|wheez|cough", "Breathing changes can reflect airway or lung disease.")]),
    "dental_pain": ("appetite", [(r"chew|drool|mouth|teeth|tooth|dropping food", "Difficulty chewing or dropping food can reflect mouth or tooth pain. An oral examination can help locate it.")]),
}


def supported(pattern, quote, answers):
    for answer in answers:
        for match in re.finditer(re.escape(quote or answer["text"]), answer["text"], re.I):
            for sign in re.finditer(pattern, match.group(), re.I):
                before = answer["text"][:match.start() + sign.start()]
                clause = re.split(r"[.,;!?]|\bbut\b", before, flags=re.I)[-1]
                if not re.search(r"\b(no|not|never|without|denies|isn't|doesn't|hasn't)\b", clause, re.I):
                    return True
    return False


def explanations(decision, species, answers):
    found = {}
    for item in decision.possibilities:
        if species == "bird" and item.cause not in ("feather_damage", "stress", "pain"):
            continue
        topics, links = LINKS[item.cause]
        if decision.topic not in topics.split():
            continue
        for pattern, message in links:
            if supported(pattern, item.evidence, answers):
                # A short model quote may omit a more informative sign from a later turn.
                if item.cause == "otitis":
                    message = next(copy for signs, copy in links if supported(signs, "", answers))
                found.setdefault(item.cause, message)
                break
    return found


def ear_summary(answers):
    """Use fixed sign descriptions, never interpolate text supplied by an owner."""
    sides = [side for side in ("left", "right") if supported(r"\b" + side + r" ear\b", "", answers)]
    location = "the ear"
    if len(sides) == 2 or supported(r"\bboth ears\b", "", answers):
        location = "both ears"
    elif sides:
        location = "the " + sides[0] + " ear"
    signs = [label for pattern, label in (
        (r"\bscratch", "scratching"), (r"\bshak\w* (?:his |her |its |the )?head|head shaking", "head shaking"),
        (r"\bsmell|\bodou?r", "odour"), (r"\bdischarge", "discharge"),
        (r"\bredness", "redness")) if supported(pattern, "", answers)]
    if not signs:
        return ""
    return "You described " + " and ".join(signs[:2]) + " affecting " + location + ". "
