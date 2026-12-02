"""
Before/after photo comparison for Module 7 (POST /verify).

php/api/update_status.php sends the citizen's original photo ("before") and
the officer's resolution photo ("after"). This module answers one question:
"is the after-photo basically the same picture as the before-photo?" - which
is what happens when an officer re-uploads the original, a screenshot of it,
or a re-compressed / resized copy instead of a real photo of the repaired spot.

Two independent signals, both computed with only Pillow + NumPy (no torch, so
this works with either app.py or app_zero_shot.py):

  * ssim      - Structural Similarity Index on 128x128 grayscale, averaged
                over 8x8 blocks. Sensitive to layout and local detail.
  * hash_sim  - 1 - Hamming distance of a 256-bit difference hash (dHash).
                Survives re-encoding, resizing and mild brightness changes.

similarity = 0.5 * ssim + 0.5 * hash_sim   (0 = unrelated, 1 = identical)

looks_resolved is False when similarity >= NEAR_DUPLICATE_THRESHOLD or the
files are byte-identical. A genuine repair changes the scene enough that the
score lands well below the threshold, even when the camera position is the same.

Known limit: this catches "nothing changed / same photo re-used". It cannot
tell a photo of a *different* place from a photo of the same place fixed, so
it is a fraud tripwire, not proof of repair.
"""
import hashlib
import io

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

NEAR_DUPLICATE_THRESHOLD = 0.90
SSIM_SIZE = 128
SSIM_BLOCK = 8
HASH_SIZE = 16          # 16x16 -> 256-bit dHash


def _load(data: bytes) -> Image.Image:
    img = Image.open(io.BytesIO(data))
    img = ImageOps.exif_transpose(img)
    return img.convert("RGB")


def _gray(img: Image.Image, size) -> np.ndarray:
    return np.asarray(img.convert("L").resize(size, Image.LANCZOS), dtype=np.float64)


def _dhash_bits(img: Image.Image) -> np.ndarray:
    px = _gray(img, (HASH_SIZE + 1, HASH_SIZE))
    return (px[:, 1:] > px[:, :-1]).flatten()


def _ssim(a: np.ndarray, b: np.ndarray) -> float:
    c1, c2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
    n = SSIM_SIZE // SSIM_BLOCK

    def blocks(x):
        return x.reshape(n, SSIM_BLOCK, n, SSIM_BLOCK).swapaxes(1, 2).reshape(n * n, -1)

    ba, bb = blocks(a), blocks(b)
    mu_a, mu_b = ba.mean(axis=1), bb.mean(axis=1)
    var_a, var_b = ba.var(axis=1), bb.var(axis=1)
    cov = ((ba - mu_a[:, None]) * (bb - mu_b[:, None])).mean(axis=1)
    score = ((2 * mu_a * mu_b + c1) * (2 * cov + c2)) / ((mu_a ** 2 + mu_b ** 2 + c1) * (var_a + var_b + c2))
    return float(np.clip(score.mean(), 0.0, 1.0))


def compare_images(before_bytes: bytes, after_bytes: bytes) -> dict:
    exact = hashlib.sha256(before_bytes).digest() == hashlib.sha256(after_bytes).digest()

    before, after = _load(before_bytes), _load(after_bytes)

    ssim = _ssim(_gray(before, (SSIM_SIZE, SSIM_SIZE)), _gray(after, (SSIM_SIZE, SSIM_SIZE)))
    hb, ha = _dhash_bits(before), _dhash_bits(after)
    hash_sim = 1.0 - float(np.count_nonzero(hb != ha)) / hb.size

    similarity = 1.0 if exact else round(0.5 * ssim + 0.5 * hash_sim, 4)
    near_duplicate = exact or similarity >= NEAR_DUPLICATE_THRESHOLD

    if exact:
        reason = "The after-photo is the same file as the original complaint photo."
    elif near_duplicate:
        reason = "The after-photo is almost identical to the original - the issue may not have been fixed."
    else:
        reason = "The after-photo differs clearly from the original."

    return {
        "similarity": similarity,
        "ssim": round(ssim, 4),
        "hash_similarity": round(hash_sim, 4),
        "exact_duplicate": exact,
        "threshold": NEAR_DUPLICATE_THRESHOLD,
        "looks_resolved": not near_duplicate,
        "reason": reason,
    }


def register(app):
    """Adds POST /verify to a Flask app (used by app.py and app_zero_shot.py)."""
    from flask import jsonify, request

    @app.post("/verify")
    def verify():
        before = request.files.get("before")
        after = request.files.get("after")
        if before is None or after is None:
            return jsonify({"error": "Upload both images using form fields 'before' and 'after'."}), 400
        try:
            return jsonify(compare_images(before.read(), after.read()))
        except (UnidentifiedImageError, OSError):
            return jsonify({"error": "One of the uploaded files is not a readable image."}), 400
        except Exception as exc:  # keep the PHP side working: it treats errors as "verification unavailable"
            return jsonify({"error": f"Could not compare images: {exc}"}), 500
