"""Train Civic Connect 16-class MobileNetV3-Large classifier."""
import argparse, json
from pathlib import Path
import torch
from torch import nn
from torch.utils.data import DataLoader
from torchvision import datasets, models, transforms
from sklearn.metrics import classification_report, confusion_matrix

HERE = Path(__file__).resolve().parent
DATASET = HERE / "dataset"
MODEL_OUT = HERE.parent / "models" / "civic_connect_mobilenet_v3.pt"
LABELS = HERE / "labels.json"

with open(LABELS, encoding="utf-8") as f:
    CLASS_NAMES = json.load(f)["classes"]
LABEL_TO_IDX = {name: i for i, name in enumerate(CLASS_NAMES)}

def make_dataset(data_root, split, tf):
    base = datasets.ImageFolder(Path(data_root) / split, transform=tf)
    unknown = [c for c in base.classes if c not in LABEL_TO_IDX]
    if unknown:
        raise SystemExit(f"Unknown class folders in {split}: {unknown}")
    base.target_transform = lambda idx: LABEL_TO_IDX[base.classes[idx]]
    return base

def evaluate(model, loader, device):
    model.eval(); yt=[]; yp=[]
    with torch.no_grad():
        for x,y in loader:
            pred=model(x.to(device)).argmax(1).cpu().tolist()
            yp.extend(pred); yt.extend(y.tolist())
    return yt,yp

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--data_dir", default=str(DATASET))
    ap.add_argument("--epochs", type=int, default=12)
    ap.add_argument("--fine_tune_epochs", type=int, default=3)
    ap.add_argument("--batch-size", type=int, default=32)
    ap.add_argument("--lr", type=float, default=1e-4)
    args=ap.parse_args()
    dataset_path=Path(args.data_dir).resolve()
    device=torch.device("cuda" if torch.cuda.is_available() else "cpu")
    train_tf=transforms.Compose([transforms.Resize((256,256)),transforms.RandomResizedCrop(224,scale=(0.75,1.0)),transforms.RandomHorizontalFlip(),transforms.RandomRotation(8),transforms.ColorJitter(brightness=.2,contrast=.2,saturation=.15),transforms.ToTensor(),transforms.Normalize([.485,.456,.406],[.229,.224,.225])])
    eval_tf=transforms.Compose([transforms.Resize((224,224)),transforms.ToTensor(),transforms.Normalize([.485,.456,.406],[.229,.224,.225])])
    train_ds=make_dataset(dataset_path,"train",train_tf); val_ds=make_dataset(dataset_path,"val",eval_tf); test_ds=make_dataset(dataset_path,"test",eval_tf)
    loaders=[DataLoader(train_ds,batch_size=args.batch_size,shuffle=True,num_workers=0),DataLoader(val_ds,batch_size=args.batch_size,shuffle=False,num_workers=0),DataLoader(test_ds,batch_size=args.batch_size,shuffle=False,num_workers=0)]
    model=models.mobilenet_v3_large(weights=models.MobileNet_V3_Large_Weights.DEFAULT)
    model.classifier[3]=nn.Linear(model.classifier[3].in_features,len(CLASS_NAMES)); model.to(device)
    for p in model.features.parameters(): p.requires_grad=False
    criterion=nn.CrossEntropyLoss(label_smoothing=.05)
    optimizer=torch.optim.AdamW(filter(lambda p:p.requires_grad,model.parameters()),lr=args.lr,weight_decay=1e-4)
    best_val=-1; best_state=None
    for epoch in range(1,args.epochs+1):
        model.train(); total=correct=0; loss_sum=0
        for x,y in loaders[0]:
            x,y=x.to(device),y.to(device); optimizer.zero_grad(); out=model(x); loss=criterion(out,y); loss.backward(); optimizer.step()
            loss_sum+=loss.item()*len(y); correct+=(out.argmax(1)==y).sum().item(); total+=len(y)
        yt,yp=evaluate(model,loaders[1],device); val=sum(a==b for a,b in zip(yt,yp))/max(1,len(yt))
        print(f"Epoch {epoch}/{args.epochs} loss={loss_sum/max(1,total):.4f} train_acc={correct/max(1,total):.4f} val_acc={val:.4f}")
        if val>best_val: best_val=val; best_state={k:v.detach().cpu().clone() for k,v in model.state_dict().items()}
    if best_state: model.load_state_dict(best_state)
    for p in model.features[-4:].parameters(): p.requires_grad=True
    optimizer=torch.optim.AdamW(filter(lambda p:p.requires_grad,model.parameters()),lr=args.lr*.2,weight_decay=1e-4)
    for epoch in range(1,args.fine_tune_epochs+1):
        model.train()
        for x,y in loaders[0]:
            x,y=x.to(device),y.to(device); optimizer.zero_grad(); loss=criterion(model(x),y); loss.backward(); optimizer.step()
        print(f"Fine-tune epoch {epoch}/{args.fine_tune_epochs} complete")
    yt,yp=evaluate(model,loaders[2],device)
    print(classification_report(yt,yp,labels=list(range(len(CLASS_NAMES))),target_names=CLASS_NAMES,zero_division=0))
    print(confusion_matrix(yt,yp,labels=list(range(len(CLASS_NAMES)))))
    MODEL_OUT.parent.mkdir(parents=True,exist_ok=True)
    torch.save({"model_state":model.state_dict(),"classes":CLASS_NAMES,"val_accuracy":best_val},MODEL_OUT)
    print(f"Saved: {MODEL_OUT}")
if __name__=="__main__": main()
