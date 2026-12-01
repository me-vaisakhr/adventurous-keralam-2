"""Reference-shape and cache checks; numeric checks do not replace render review."""
import json,array,math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];meta=json.loads((ROOT/'assets/cloth-clips.json').read_text())
for clip in meta:
 if not clip.get('fold_variants'):continue
 cols=clip['cols'];rows=clip['rows'];stride=cols*rows*3
 for style,file in clip['fold_variants'].items():
  values=array.array('f');values.frombytes((ROOT/'assets'/file).read_bytes())
  assert len(values)==stride*clip['frames']
  assert all(math.isfinite(v)and abs(v)<5 for v in values)
  seam=max(abs(values[i]-values[-stride+i])for i in range(stride));assert seam<.00001
  jump=0
  for frame in range(1,clip['frames']):
   jump=max(jump,max(sum((values[frame*stride+i+k]-values[(frame-1)*stride+i+k])**2 for k in range(3))**.5 for i in range(0,stride,3)))
  assert jump<.12,(clip['label'],style,'frame jump',jump)
  if clip['label']=='Standing':
   def z(col):return values[((rows-1)*cols+col)*3+1]
   sag=min(z(65),z(cols-1))-z(65+(cols-65)//2)
   assert sag>(.10 if style=='pouch'else .04),(style,'Front edge is a band rather than a hanging fold',sag)
   assert abs(values[((rows-1)*cols+65)*3])<.025,'Free edge must stay near front centre'
   print('STANDING_FRONT_SAG',style,round(sag,4),'m')
  print('DRAPE_CACHE',clip['label'],style,'max_step_m',round(jump,4),'seam',seam)
print('DRAPED_FOLD_INTEGRITY_PASS')
