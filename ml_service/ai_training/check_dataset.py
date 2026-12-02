"""Check prepared Civic Connect dataset counts."""
import argparse,json
from pathlib import Path
HERE=Path(__file__).resolve().parent
with open(HERE/'labels.json',encoding='utf-8') as f: CLASSES=json.load(f)['classes']
ap=argparse.ArgumentParser(); ap.add_argument('--data_dir',default=str(HERE/'dataset')); args=ap.parse_args()
root=Path(args.data_dir)
for split in ('train','val','test'):
 print('\n'+split)
 for c in CLASSES:
  d=root/split/c; n=sum(1 for p in d.iterdir() if p.is_file()) if d.exists() else 0
  print(f'{c:28s} {n}')
