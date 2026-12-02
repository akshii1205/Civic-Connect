"""
Civic Connect - zero-shot AI service (no training required).

Drop-in swap for app.py: same routes (/health, /predict, /classify), same
request format (multipart field "image" or "file"), same response JSON
shape - so php/api/classify_preview.php and js/report.js need NO changes.

To use this instead of the trained MobileNet model, just run this file
instead of app.py:

    py app_zero_shot.py

It listens on the same port (5000 by default / $PORT).

First run needs internet once to download the pretrained CLIP weights
(~350 MB). After that it's cached locally and works offline.
"""

import io
import os

from flask import Flask, jsonify, request
from PIL import Image, UnidentifiedImageError

import verify
import zero_shot_classify as zsc

app = Flask(__name__)
verify.register(app)   # adds POST /verify (before/after photo comparison)

# Load the model at import time so the first request isn't slow, and so
# /health can report a real status immediately.
_load_error = None
try:
    zsc.load_backend()
except Exception as exc:  # e.g. no internet on first run to fetch weights
    _load_error = str(exc)


@app.get("/health")
def health():
    return jsonify({
        "ok": _load_error is None,
        "model_loaded": _load_error is None,
        "backend": "clip_zero_shot",
        "clip_model": zsc.MODEL_NAME,
        "clip_pretrained": zsc.PRETRAINED,
        "classes": list(zsc.CIVIC_PROMPTS.keys()),
        "load_error": _load_error,
    })


@app.post("/predict")
@app.post("/classify")
def predict():
    if _load_error is not None:
        return jsonify({
            "error": "CLIP model failed to load.",
            "message": _load_error,
        }), 503

    file = request.files.get("image") or request.files.get("file")
    if file is None:
        return jsonify({"error": "Upload an image using form field 'image'."}), 400

    try:
        image = Image.open(io.BytesIO(file.read()))
        return jsonify(zsc.classify_image(image))
    except (UnidentifiedImageError, OSError):
        return jsonify({"error": "The uploaded file is not a readable image."}), 400
    except Exception as exc:
        return jsonify({"error": f"Could not process image: {exc}"}), 400


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="127.0.0.1", port=port, debug=False)
