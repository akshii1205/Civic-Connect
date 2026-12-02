"""Run a trained Civic Connect model on one image."""
import argparse,json
from pathlib import Path
import torch
from PIL import Image
from torchvision import models,transforms
HERE=Path(__file__).resolve().parent
MODEL=HERE.parent/'models'/'civic_connect_mobilenet_v3.pt'
ap=argparse.ArgumentParser(); ap.add_argument('image'); ap.add_argument('--model',default=str(MODEL)); args=ap.parse_args()
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
ck=torch.load(args.model,map_location=device); CLASSES=ck.get('classes', []); state=ck.get('model_state_dict', ck.get('model_state', ck)); m=models.mobilenet_v3_large(weights=None); m.classifier[3]=torch.nn.Linear(m.classifier[3].in_features,len(CLASSES)); m.load_state_dict(ck['model_state_dict'] if 'model_state_dict' in ck else (ck['model_state'] if 'model_state' in ck else ck)); m.to(device).eval()
tf=transforms.Compose([transforms.Resize((224,224)),transforms.ToTensor(),transforms.Normalize([.485,.456,.406],[.229,.224,.225])])
x=tf(Image.open(args.image).convert('RGB')).unsqueeze(0).to(device)
with torch.no_grad(): p=torch.softmax(m(x),1)[0]
v,i=torch.topk(p,min(3,len(CLASSES)))
for a,b in zip(v.tolist(),i.tolist()): print(f'{CLASSES[b]}: {a*100:.2f}%')
