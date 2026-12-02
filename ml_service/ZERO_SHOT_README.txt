CIVIC CONNECT - ZERO-SHOT AI BACKEND (no training required)
==============================================================

You now have TWO interchangeable AI backends. Only run ONE at a time -
both use the same port and the same API, so PHP/JS never need to change.

1) app.py               - trained MobileNetV3 model, covers 5 categories
                           (Road/Pothole, Garbage/Waste, Streetlight,
                           Public Property Damage, Parking) + No Civic Issue.
                           Fast, fully offline, but limited to the classes
                           it was actually trained on.

2) app_zero_shot.py      - CLIP zero-shot model, covers ALL 15 categories
                           immediately with NO training and NO dataset.
                           Also correctly rejects non-civic photos
                           (documents, selfies, screenshots) instead of
                           forcing them into a civic category, because it
                           checks the photo against those descriptions too.

WHY THIS EXISTS
---------------
Training a real classifier for the other 10 categories needs licensed
public datasets (Kaggle/Roboflow/Zenodo/etc.) that this project can't
redistribute and that need to be gathered manually - see
ai_training/DATASET_SOURCES.txt. Zero-shot CLIP needs none of that: you
just describe each category in plain English and it uses knowledge from
its own (huge, already-completed) pretraining. It won't be as sharp as a
properly trained model on a huge labeled dataset, but for a student
project it is a legitimate, correct engineering approach (this is a real,
citable technique - "zero-shot image classification") and it's honest:
it doesn't pretend to have learned something it wasn't actually trained on.

HOW TO RUN IT
--------------
  cd ml_service
  py -m pip install -r requirements.txt
  py app_zero_shot.py

First run needs internet ONCE to download the pretrained CLIP weights
(~350 MB, from Hugging Face / OpenAI's CDN). After that they're cached
locally (usually under your user profile's .cache folder) and it runs
fully offline.

Check it's up:
  http://localhost:5000/health
  -> should show "backend": "clip_zero_shot", "ok": true, and all 15
     classes listed.

TUNING
------
zero_shot_classify.py has two constants near the top:
  CONFIDENCE_MIN = 0.35   # minimum score to trust the top prediction
  MARGIN_MIN     = 0.06   # minimum gap between 1st and 2nd place
If it's guessing wrong too confidently, raise CONFIDENCE_MIN. If it's
too often falling back to "choose manually", lower it slightly. There's
no dataset to "retrain" here - it's just a threshold you tune by testing
with real sample photos from your uploads/ folder.

You can also add/edit the prompt sentences in CIVIC_PROMPTS and
REJECT_PROMPTS in zero_shot_classify.py - more specific, descriptive
prompts generally improve accuracy without any training.

SWITCHING BACK
--------------
Just stop app_zero_shot.py and run app.py instead. Nothing else to change.
