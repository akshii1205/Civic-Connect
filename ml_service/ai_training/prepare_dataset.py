"""Prepare a unified dataset from legally downloaded public datasets."""
import argparse, hashlib, json, random, shutil
from pathlib import Path
HERE=Path(__file__).resolve().parent
with open(HERE/'labels.json',encoding='utf-8') as f: CLASSES=json.load(f)['classes']
ALIASES={'pothole':'Road_Damage_Pothole','road_damage':'Road_Damage_Pothole','cracked_road':'Road_Damage_Pothole','road_crack':'Road_Damage_Pothole','garbage':'Garbage_Waste','waste':'Garbage_Waste','broken_streetlight':'Streetlight','streetlight':'Streetlight','water_leak':'Water_Supply','leaking_pipeline':'Water_Supply','open_drain':'Drainage','waterlogging':'Drainage','fallen_tree':'Tree_Garden','tree':'Tree_Garden','stray_animal':'Stray_Animals','stray_animals':'Stray_Animals','illegal_parking':'Parking','parking':'Parking','graffiti':'Public_Property_Damage','broken_sign':'Public_Property_Damage','broken_bus_shelter':'Public_Property_Damage','damaged_concrete_structures':'Public_Property_Damage','damaged_electric_poles':'Public_Property_Damage','damaged_road_signs':'Public_Property_Damage','open_manhole':'Sewerage','open_sewage':'Sewerage','sewer':'Sewerage','mosquito_spot':'Mosquito_Vector','mosquito':'Mosquito_Vector','traffic_signal':'Traffic_Signal','public_toilet':'Public_Toilet','toilet':'Public_Toilet','encroached_footpath':'Encroachment','clear_footpath':'No_Civic_Issue','normal_road':'No_Civic_Issue','good_road':'No_Civic_Issue','normal_street':'No_Civic_Issue','normal_streetlight':'No_Civic_Issue','others':'Other_Civic','other':'Other_Civic'}
EXTS={'.jpg','.jpeg','.png','.webp','.bmp'}
def norm(s): return s.strip().lower().replace('-','_').replace(' ','_')
def sha1(p):
 h=hashlib.sha1();
 with open(p,'rb') as f:
  for chunk in iter(lambda:f.read(1024*1024),b''): h.update(chunk)
 return h.hexdigest()
def main():
 ap=argparse.ArgumentParser(); ap.add_argument('--raw_dir',default=str(HERE/'raw_sources')); ap.add_argument('--output',default=str(HERE/'dataset')); ap.add_argument('--seed',type=int,default=42); ap.add_argument('--val',type=float,default=.15); ap.add_argument('--test',type=float,default=.15); args=ap.parse_args()
 raw=Path(args.raw_dir); out=Path(args.output)
 if not raw.exists(): raise SystemExit(f'Create {raw} and put legally downloaded datasets inside it first.')
 found=[]
 for p in raw.rglob('*'):
  if p.is_file() and p.suffix.lower() in EXTS:
   key=norm(p.parent.name); target=ALIASES.get(key, p.parent.name if p.parent.name in CLASSES else None)
   if target in CLASSES: found.append((p,target))
 if not found: raise SystemExit('No recognized images found. Organize raw_sources into class folders recognized by the script.')
 seen=set(); unique=[]
 for p,c in found:
  h=sha1(p)
  if h not in seen: seen.add(h); unique.append((p,c))
 random.seed(args.seed); by={c:[] for c in CLASSES}
 for p,c in unique: by[c].append(p)
 if out.exists(): shutil.rmtree(out)
 for c in CLASSES:
  items=by[c]; random.shuffle(items); n=len(items); nt=int(n*args.test); nv=int(n*args.val); splits={'test':items[:nt],'val':items[nt:nt+nv],'train':items[nt+nv:]}
  for split,paths in splits.items():
   if not paths: continue  # skip creating empty class folders - torchvision ImageFolder errors on an empty class dir
   d=out/split/c; d.mkdir(parents=True,exist_ok=True)
   for i,src in enumerate(paths): shutil.copy2(src,d/f'{i:06d}{src.suffix.lower()}')
 print('Prepared dataset:')
 for c in CLASSES: print(f'{c:28s} {len(by[c])}')
 print(f'Output: {out}')
if __name__=='__main__': main()
