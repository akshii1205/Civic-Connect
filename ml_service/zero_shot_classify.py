"""
Civic Connect - Zero-shot photo classifier (no training required).

Uses OpenAI CLIP (via open_clip) to classify a photo against plain-English
descriptions of every civic category, instead of a small closed-set model
trained on a limited dataset. This is what lets it cover ALL categories
immediately, without collecting/training a dataset for each one - and lets
it correctly say "not a civic issue" for things a closed-set classifier
would be forced to mis-bucket (documents, selfies, screenshots, etc.),
because those are given their own competing prompts instead of only
"normal street" being the single reject option.

First run needs internet access once, to download the pretrained CLIP
weights (~350 MB for ViT-B-32). After that they are cached locally
(default: ~/.cache/huggingface or ~/.cache/clip) and no internet is
needed to run predictions.

This module only implements the classification logic. app_zero_shot.py
wraps it in the same Flask API shape as app.py (/health, /predict,
/classify) so it's a drop-in swap - no PHP/JS changes needed.
"""

from dataclasses import dataclass

import torch
import open_clip
from PIL import Image

MODEL_NAME = "ViT-B-32"
PRETRAINED = "openai"

# ---------------------------------------------------------------------------
# Civic categories: text matches the DB `categories.name` exactly (see
# database/schema.sql) so classify_preview.php's lookup keeps working
# unmodified.
# ---------------------------------------------------------------------------
CIVIC_PROMPTS = {
    "Road / Pothole": "a photo of a pothole or a cracked, broken, damaged road surface",
    "Garbage / Waste": "a photo of a pile of garbage, trash, litter or illegal waste dumping on the ground",
    "Streetlight": "a photo of a broken, damaged, fallen or non-working streetlight pole",
    "Water Supply": "a photo of a leaking or burst water supply pipe, or water leaking onto a street",
    "Drainage": "a photo of a blocked, overflowing or clogged drain, or a waterlogged flooded street",
    "Public Property Damage": "a photo of damaged or vandalized public property, such as a broken bench, wall, bus stop or park equipment",
    "Stray Animals": "a photo of stray dogs, cattle or other stray animals roaming a street",
    "Encroachment": "a photo of a footpath or road illegally blocked by shops, stalls or construction encroachment",
    "Sewerage": "a photo of an open manhole, broken sewer cover, or overflowing sewage on a street",
    "Tree / Garden": "a photo of a fallen tree, broken tree branch, or an overgrown, unmaintained public garden",
    "Traffic Signal": "a photo of a broken, damaged or malfunctioning traffic signal light",
    "Public Toilet": "a photo of a dirty, damaged or poorly maintained public toilet",
    "Mosquito / Vector Control": "a photo of stagnant dirty water where mosquitoes can breed",
    "Parking": "a photo of vehicles illegally or improperly parked, blocking a road or footpath",
    "Other Civic Services": "a photo of some other municipal or civic infrastructure problem",
}

# Reject / "not a civic issue" prompts. Several sub-types compete directly
# against the civic prompts above so CLIP has a genuine alternative to pick
# instead of forcing a random civic label onto irrelevant photos. All of
# them collapse to the single "No Civic Issue" category in the response,
# but each keeps its own human-readable reason.
REJECT_PROMPTS = {
    "No_Civic_Issue": (
        "a photo of a normal, clean, well-maintained street or public place with no visible problem",
        "The photo looks like a normal scene with no visible civic problem.",
    ),
    "Reject_Document": (
        "a photo of a paper document, certificate, ID card, letter, invoice or printed page with text on it",
        "This looks like a document or certificate, not a civic issue photo. Please upload a photo of the actual problem.",
    ),
    "Reject_Person": (
        "a photo of a person's face, a selfie, or a portrait photo",
        "This looks like a photo of a person, not a civic issue. Please upload a photo of the actual problem.",
    ),
    "Reject_Screenshot": (
        "a screenshot of a phone or computer screen, an app, a chat or a website",
        "This looks like a screenshot, not a civic issue photo. Please upload a photo of the actual problem.",
    ),
    "Reject_Indoor": (
        "a photo of an indoor scene, food, or an everyday household object unrelated to a public civic issue",
        "This doesn't look like a public civic issue photo. Please upload a photo of the actual problem outdoors.",
    ),
}

ALL_LABELS = list(CIVIC_PROMPTS.keys()) + list(REJECT_PROMPTS.keys())
ALL_PROMPTS = [CIVIC_PROMPTS[k] for k in CIVIC_PROMPTS] + [REJECT_PROMPTS[k][0] for k in REJECT_PROMPTS]

# Tune these two if predictions feel too trigger-happy or too indecisive.
# Zero-shot CLIP similarity scores are naturally less "spiky" than a
# trained classifier's softmax, so these are lower than app.py's 0.65/0.10.
CONFIDENCE_MIN = 0.35
MARGIN_MIN = 0.06


@dataclass
class ClipBackend:
    device: torch.device
    model: object
    preprocess: object
    text_features: torch.Tensor  # (num_labels, dim), L2-normalized


_backend: "ClipBackend | None" = None


def load_backend() -> ClipBackend:
    """Load CLIP once and pre-compute the (fixed) text embeddings for every
    label prompt, so each request only has to embed the image."""
    global _backend
    if _backend is not None:
        return _backend

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model, _, preprocess = open_clip.create_model_and_transforms(
        MODEL_NAME, pretrained=PRETRAINED
    )
    tokenizer = open_clip.get_tokenizer(MODEL_NAME)
    model.to(device).eval()

    with torch.no_grad():
        tokens = tokenizer(ALL_PROMPTS).to(device)
        text_features = model.encode_text(tokens)
        text_features = text_features / text_features.norm(dim=-1, keepdim=True)

    _backend = ClipBackend(device=device, model=model, preprocess=preprocess, text_features=text_features)
    return _backend


def _photo_verification(image: Image.Image):
    width, height = image.size
    if width < 160 or height < 160:
        return False, "Image is too small. Upload a clearer photo (minimum 160×160 pixels)."
    if image.mode not in {"RGB", "RGBA", "L", "P"}:
        return False, "Unsupported image format."
    return True, "Image decoded successfully and is large enough for visual classification."


def classify_image(image: Image.Image) -> dict:
    """Same response shape as app.py's predict_image(), so app_zero_shot.py
    can be a drop-in swap for app.py."""
    backend = load_backend()

    verified, verification_reason = _photo_verification(image)
    if not verified:
        return {
            "category": "Unclassified",
            "confidence": 0.0,
            "low_confidence": True,
            "reason": verification_reason,
            "photo_verified": False,
            "verification_reason": verification_reason,
            "top_predictions": [],
            "no_civic_issue": False,
        }

    with torch.no_grad():
        x = backend.preprocess(image.convert("RGB")).unsqueeze(0).to(backend.device)
        image_features = backend.model.encode_image(x)
        image_features = image_features / image_features.norm(dim=-1, keepdim=True)
        logits = 100.0 * image_features @ backend.text_features.T
        probs = logits.softmax(dim=-1)[0]

    values, indices = torch.topk(probs, k=min(3, len(ALL_LABELS)))
    top = []
    for value, index in zip(values.cpu(), indices.cpu()):
        label = ALL_LABELS[int(index)]
        display = label if label in CIVIC_PROMPTS else "No Civic Issue"
        top.append({
            "category": display,
            "model_class": label,
            "confidence": round(float(value), 4),
        })

    best_label = ALL_LABELS[int(indices[0])]
    best_confidence = float(values[0])
    second_confidence = float(values[1]) if len(values) > 1 else 0.0
    low_confidence = (
        best_confidence < CONFIDENCE_MIN
        or (best_confidence - second_confidence) < MARGIN_MIN
    )

    if best_label in REJECT_PROMPTS:
        _, reason = REJECT_PROMPTS[best_label]
        if low_confidence:
            return {
                "category": "Unclassified",
                "confidence": round(best_confidence, 4),
                "low_confidence": True,
                "reason": "Low confidence or ambiguous prediction. Choose the category manually after reviewing the photo.",
                "photo_verified": True,
                "verification_reason": verification_reason,
                "top_predictions": top,
                "no_civic_issue": False,
            }
        return {
            "category": "No Civic Issue",
            "confidence": round(best_confidence, 4),
            "low_confidence": False,
            "reason": reason,
            "photo_verified": True,
            "verification_reason": verification_reason,
            "top_predictions": top,
            "no_civic_issue": True,
        }

    if low_confidence:
        return {
            "category": "Unclassified",
            "confidence": round(best_confidence, 4),
            "low_confidence": True,
            "reason": "Low confidence or ambiguous prediction. Choose the category manually after reviewing the photo.",
            "photo_verified": True,
            "verification_reason": verification_reason,
            "top_predictions": top,
            "no_civic_issue": False,
        }

    return {
        "category": best_label,
        "confidence": round(best_confidence, 4),
        "low_confidence": False,
        "reason": "Model prediction (zero-shot CLIP)",
        "photo_verified": True,
        "verification_reason": verification_reason,
        "top_predictions": top,
        "no_civic_issue": False,
    }
