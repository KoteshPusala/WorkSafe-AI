from typing import Optional

CANONICAL_CLASSES = [
    "person",
    "helmet",
    "no_helmet",
    "safety_vest",
    "no_safety_vest",
    "goggles",
    "no_goggles",
    "gloves",
    "no_gloves",
    "safety_boots",
    "no_safety_boots",
    "respirator",
    "no_respirator",
    "safety_harness",
    "no_safety_harness",
]

CLASS_MAPPINGS = {
    # Person
    "person": "person",
    "worker": "person",
    "people": "person",

    # Helmet / Hardhat
    "helmet": "helmet",
    "hard hat": "helmet",
    "hardhat": "helmet",
    "safety helmet": "helmet",
    "no helmet": "no_helmet",
    "no-helmet": "no_helmet",
    "no hard hat": "no_helmet",
    "no_hardhat": "no_helmet",

    # Safety Vest
    "safety vest": "safety_vest",
    "safety_vest": "safety_vest",
    "vest": "safety_vest",
    "hi-vis": "safety_vest",
    "hi-vis vest": "safety_vest",
    "high-visibility vest": "safety_vest",
    "no safety vest": "no_safety_vest",
    "no_safety_vest": "no_safety_vest",
    "no vest": "no_safety_vest",
    "no hi-vis": "no_safety_vest",

    # Eye Protection
    "goggles": "goggles",
    "safety glasses": "goggles",
    "eye protection": "goggles",
    "safety goggles": "goggles",
    "glasses": "goggles",
    "no goggles": "no_goggles",
    "no_goggles": "no_goggles",
    "no safety glasses": "no_goggles",

    # Gloves
    "gloves": "gloves",
    "safety gloves": "gloves",
    "glove": "gloves",
    "no gloves": "no_gloves",
    "no_gloves": "no_gloves",

    # Safety Boots
    "safety boots": "safety_boots",
    "safety_boots": "safety_boots",
    "boots": "safety_boots",
    "safety shoes": "safety_boots",
    "steel-toe boots": "safety_boots",
    "no safety boots": "no_safety_boots",
    "no_safety_boots": "no_safety_boots",
    "no boots": "no_safety_boots",

    # Respirator / Mask
    "mask": "respirator",
    "respirator": "respirator",
    "face mask": "respirator",
    "dust mask": "respirator",
    "no mask": "no_respirator",
    "no respirator": "no_respirator",
    "no_respirator": "no_respirator",

    # Safety Harness (fall protection)
    "harness": "safety_harness",
    "safety harness": "safety_harness",
    "safety_harness": "safety_harness",
    "fall harness": "safety_harness",
    "fall arrest": "safety_harness",
    "pfas": "safety_harness",
    "no harness": "no_safety_harness",
    "no safety harness": "no_safety_harness",
    "no_safety_harness": "no_safety_harness",
    "no fall harness": "no_safety_harness",
}

PPE_CATEGORIES = {
    "helmet": "helmet",
    "no_helmet": "helmet",
    "safety_vest": "safety_vest",
    "no_safety_vest": "safety_vest",
    "goggles": "goggles",
    "no_goggles": "goggles",
    "gloves": "gloves",
    "no_gloves": "gloves",
    "safety_boots": "safety_boots",
    "no_safety_boots": "safety_boots",
    "respirator": "respirator",
    "no_respirator": "respirator",
    "safety_harness": "safety_harness",
    "no_safety_harness": "safety_harness",
}


def map_to_canonical(class_name: str) -> Optional[str]:
    cleaned = class_name.strip().lower()
    if cleaned in CLASS_MAPPINGS:
        return CLASS_MAPPINGS[cleaned]
    # Check if exact match in canonical
    if cleaned in CANONICAL_CLASSES:
        return cleaned
    return None


def is_ppe_class(canonical: str) -> bool:
    return canonical in PPE_CATEGORIES


def is_negative_ppe(canonical: str) -> bool:
    return canonical.startswith("no_")


def get_ppe_category(canonical: str) -> Optional[str]:
    return PPE_CATEGORIES.get(canonical)


# Human-readable display names for PPE categories
PPE_DISPLAY_NAMES = {
    "helmet": "Safety Helmet",
    "safety_vest": "Safety Vest",
    "goggles": "Safety Goggles",
    "gloves": "Protective Gloves",
    "safety_boots": "Safety Boots",
    "respirator": "Respirator / Mask",
    "safety_harness": "Safety Harness",
}

# Which zone each PPE item belongs to on the worker body
PPE_BODY_ZONES = {
    "helmet": "head",
    "no_helmet": "head",
    "goggles": "head",
    "no_goggles": "head",
    "respirator": "head",
    "no_respirator": "head",
    "safety_vest": "torso",
    "no_safety_vest": "torso",
    "gloves": "torso",
    "no_gloves": "torso",
    "safety_harness": "torso",
    "no_safety_harness": "torso",
    "safety_boots": "feet",
    "no_safety_boots": "feet",
}
