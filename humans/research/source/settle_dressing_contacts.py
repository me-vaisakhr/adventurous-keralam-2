"""Damp discrete nearest-surface contact changes without moving active grips.

The collision projection can switch triangles as the raised leg lowers. Filter
only abrupt changes in acceleration, with a bounded displacement per pass.
Convex temporal averaging does not add an outward garment offset.
"""
from pathlib import Path
import array,json,math
R=Path(__file__).resolve().parents[1]
for label in ['Wear','Fold','Unfold']:
 path=R/'assets/dressing'/f'{label}.json';d=json.loads(path.read_text());cache=R/'assets'/d['file'];a=array.array('f');a.frombytes(cache.read_bytes());n=d['cols']*d['rows'];stride=n*3
 held=[{g['row']*d['cols']+g['col'] for g in d['grips'][f]+d.get('foot_pins',[[]for _ in range(d['frames'])])[f]}for f in range(d['frames'])]
 maximum=0
 for _ in range(0 if d.get('contact_settling')else 2):
  source=a[:]
  for f in range(1,d['frames']-1):
   for v in range(2*d['cols'],n):
    if v in held[f]:continue
    i=f*stride+v*3;delta=[(source[i-stride+k]+source[i+stride+k])*.5-source[i+k]for k in range(3)];length=math.sqrt(sum(x*x for x in delta))
    if length<=.020:continue
    scale=min(.5,.012/length);maximum=max(maximum,length*scale)
    for k in range(3):a[i+k]+=delta[k]*scale
 silhouette=0
 if label=='Fold':
  for f in range(d['frames']):
   moving=d.get('leg_lifts',[0]*d['frames'])[f]>.02;limit=max(.269,d['support_radii'][f]+.034)if moving else .269
   for v in range(2*d['cols'],n):
    if v in held[f]:continue
    i=f*stride+v*3;x=a[i]-.012;z=a[i+2]-.012;radius=math.hypot(x,z)
    if radius>limit:
     silhouette=max(silhouette,radius-limit);a[i]=.012+x*limit/radius;a[i+2]=.012+z*limit/radius
 cache.write_bytes(a.tobytes());d['silhouette_settling']={'maximum_correction_m':silhouette,'active_anchors_preserved':True};d['contact_settling']={'passes':2,'acceleration_threshold_m':.020,'maximum_correction_per_pass_m':max(maximum,d.get('contact_settling',{}).get('maximum_correction_per_pass_m',0)),'active_anchors_preserved':True};path.write_text(json.dumps(d,separators=(',',':')));print('DRESSING_CONTACT_SETTLING',label,maximum)
