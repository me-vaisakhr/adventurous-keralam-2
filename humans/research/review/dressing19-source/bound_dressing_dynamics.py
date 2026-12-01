"""Retain reference sheet construction, allowing at most 8 mm of simulated settling.

The cloth simulation is secondary motion; it must not destroy the doubled sheet
or pull the surface through knees during the authored deep reach.
"""
from pathlib import Path
import json,array,math,shutil
R=Path(__file__).resolve().parents[1]
for label in ['Wear','Fold','Unfold']:
 p=R/'assets/dressing'/f'{label}.json';d=json.loads(p.read_text());g=json.loads((R/'assets/dressing-guides'/f'{label}.json').read_text());raw=array.array('f');raw.frombytes((R/'assets'/d['file']).read_bytes());guide=array.array('f');guide.frombytes((R/'assets'/g['file']).read_bytes());gc=g['cols'];gr=g['rows'];n=d['cols']*d['rows'];stride=n*3;max_change=0
 for f in range(d['frames']):
  held={v['row']*d['cols']+v['col']for v in d['grips'][f]}
  for row in range(d['rows']):
   y=row/(d['rows']-1)*(gr-1);j=int(y);k=min(j+1,gr-1);fy=y-j
   for col in range(d['cols']):
    i=row*d['cols']+col
    if i in held:continue
    x=col/(d['cols']-1)*(gc-1);a=int(x);b=min(a+1,gc-1);fx=x-a;target=[]
    for axis in range(3):
     lo=guide[(f*gc*gr+j*gc+a)*3+axis]*(1-fx)+guide[(f*gc*gr+j*gc+b)*3+axis]*fx;hi=guide[(f*gc*gr+k*gc+a)*3+axis]*(1-fx)+guide[(f*gc*gr+k*gc+b)*3+axis]*fx;target.append(lo*(1-fy)+hi*fy)
    offset=f*stride+i*3;delta=[raw[offset+axis]-target[axis]for axis in range(3)];dist=math.sqrt(sum(v*v for v in delta));max_change=max(max_change,dist)
    if dist>.008:
     for axis in range(3):raw[offset+axis]=target[axis]+delta[axis]*(.008/dist)
 cache=R/'assets'/d['file'];shutil.copy2(cache,cache.with_suffix('.unbounded.bin'));cache.write_bytes(raw.tobytes());d['secondary_motion']={'maximum_simulated_offset_m':.008,'maximum_unbounded_offset_m':max_change,'purpose':'Preserve reference drape and modesty during deep reaches'};d['solver']='Authored material sheet with bounded offline cotton secondary motion';p.write_text(json.dumps(d,separators=(',',':')));print('BOUNDED_DRESSING',label,round(max_change,4))
