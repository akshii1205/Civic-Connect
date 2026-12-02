import io
import os
from pathlib import Path

import torch
from PIL import Image, UnidentifiedImageError
from flask import Flask, jsonify, request
from torchvision import models, transforms

import verify

SERVICE_DIR = Path(__file__).resolve().parent
MODEL_PATH = SERVICE_DIR / "models" / "civic_connect_6class_mobilenet.pt"

# This checkpoint contains the classes it was actually trained on.
# Do not use the 16-class training label list here until a 16-class
# checkpoint has been trained.
MODEL_CLASSES = []
NO_ISSUE_CLASS = "No_Civic_Issue"
CATEGORY_MAP = {
    "Road_Damage_Pothole": "Road / Pothole",
    "Garbage_Waste": "Garbage / Waste",
    "Streetlight": "Streetlight",
    "Public_Property_Damage": "Public Property Damage",
    "Parking": "Parking",
}

DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")
model = None

transform = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
])


def load_model():
    global model, MODEL_CLASSES

    if not MODEL_PATH.exists():
        model = None
        MODEL_CLASSES = []
        return False

    checkpoint = torch.load(MODEL_PATH, map_location=DEVICE)

    MODEL_CLASSES = checkpoint.get("classes", [])
    state_dict = checkpoint.get("model_state_dict", checkpoint.get("model_state"))

    if not MODEL_CLASSES or state_dict is None:
        raise RuntimeError("Invalid Civic Connect model checkpoint.")

    model = models.mobilenet_v3_large(weights=None)
    model.classifier[3] = torch.nn.Linear(
        model.classifier[3].in_features,
        len(MODEL_CLASSES),
    )
    model.load_state_dict(state_dict)
    model.to(DEVICE)
    model.eval()
    return True


load_model()
app = Flask(__name__)
verify.register(app)   # adds POST /verify (before/after photo comparison)


@app.get("/health")
def health():
    return jsonify({
        "ok": True,
        "model_loaded": model is not None,
        "classes": MODEL_CLASSES,
        "device": str(DEVICE),
        "model_path": str(MODEL_PATH),
    })


def _photo_verification(image):
    width, height = image.size

    if width < 160 or height < 160:
        return False, "Image is too small. Upload a clearer photo (minimum 160×160 pixels)."

    if image.mode not in {"RGB", "RGBA", "L", "P"}:
        return False, "Unsupported image format."

    return True, "Image decoded successfully and is large enough for visual classification."


def predict_image(image):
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
        }

    x = transform(image.convert("RGB")).unsqueeze(0).to(DEVICE)

    with torch.no_grad():
        logits = model(x)
        probs = torch.softmax(logits, dim=1)[0]

    values, indices = torch.topk(
        probs,
        k=min(3, len(MODEL_CLASSES)),
    )

    top = []

    for value, index in zip(values.cpu(), indices.cpu()):
        model_class = MODEL_CLASSES[int(index)]
        top.append({
            "category": CATEGORY_MAP.get(model_class, model_class),
            "model_class": model_class,
            "confidence": round(float(value), 4),
        })

    best = top[0]
    second = top[1]["confidence"] if len(top) > 1 else 0.0
    low_confidence = (
        best["confidence"] < 0.65
        or (best["confidence"] - second) < 0.10
    )

    best_model_class = MODEL_CLASSES[int(indices[0])]

    if best_model_class == NO_ISSUE_CLASS and not low_confidence:
        return {
            "category": "No Civic Issue",
            "confidence": best["confidence"],
            "low_confidence": False,
            "reason": "The model classified the image as a normal scene with no visible civic issue.",
            "photo_verified": True,
            "verification_reason": "Image is valid for classification and no civic issue was detected.",
            "top_predictions": top,
            "no_civic_issue": True,
        }

    if low_confidence:
        return {
            "category": "Unclassified",
            "confidence": best["confidence"],
            "low_confidence": True,
            "reason": "Low confidence or ambiguous prediction. Choose the category manually after reviewing the photo.",
            "photo_verified": True,
            "verification_reason": verification_reason,
            "top_predictions": top,
            "no_civic_issue": False,
        }

    return {
        "category": best["category"],
        "confidence": best["confidence"],
        "low_confidence": False,
        "reason": "Model prediction",
        "photo_verified": True,
        "verification_reason": verification_reason,
        "top_predictions": top,
        "no_civic_issue": False,
    }


@app.post("/predict")
@app.post("/classify")
def predict():
    if model is None:
        return jsonify({
            "error": "Trained AI model not found.",
            "message": "Place the trained model at ml_service/models/civic_connect_6class_mobilenet.pt.",
            "model_path": str(MODEL_PATH),
        }), 503

    file = request.files.get("image") or request.files.get("file")

    if file is None:
        return jsonify({
            "error": "Upload an image using form field 'image'."
        }), 400

    try:
        image = Image.open(io.BytesIO(file.read()))
        return jsonify(predict_image(image))
    except (UnidentifiedImageError, OSError):
        return jsonify({
            "error": "The uploaded file is not a readable image."
        }), 400
    except Exception as exc:
        return jsonify({
            "error": f"Could not process image: {exc}"
        }), 400


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="127.0.0.1", port=port, debug=False)
