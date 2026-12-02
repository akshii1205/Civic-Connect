CIVIC CONNECT - FINAL INTEGRATED AI

The AI is integrated into this project. The included checkpoint is a real trained 2-class MobileNetV3-Large model.

IMPORTANT: the included checkpoint was trained only for Road_Damage_Pothole and No_Civic_Issue. It is not a trained 16-class model. Public dataset images are external and are not redistributed.

Install:
  cd Civic Connect\ml_service
  py -m pip install -r requirements.txt

The included model can be started directly; no dataset download is required for the included checkpoint.

Prepare public datasets for future expansion to additional classes:
  cd ai_training
  mkdir raw_sources
  Download/use public datasets listed in DATASET_SOURCES.txt and organize source class folders under raw_sources.

Build the unified dataset:
  py prepare_dataset.py
  py check_dataset.py

Train:
  py train.py --epochs 12 --fine_tune_epochs 3

Start AI:
  cd ..
  py app.py

Check:
  http://localhost:5000/health

PHP already calls /classify through php/api/classify_preview.php.
Confidence returned to the web app is 0..1, matching report.js.
No_Civic_Issue is a reject class and is not a database complaint category.
