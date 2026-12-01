"""Open only the outer waist overlap while fingers insert or withdraw the corner.

The inner wrap stays covered; the original sheet and material coordinates remain
continuous. This cloth-only guide modifier does not change body motion.
"""
from pathlib import Path
import json,array,math
R=Path(__file__).resolve().parents[1]
def smooth(t):t=max(0,min(1,t));return t*t*(3-2*t)
for label in ['Fold','Unfold']:
 path=R/'assets/dressing-guides'/f'{label}.json';d=json.loads(path.read_text())
 if d.get('waist_opening'):continue
 cache=R/'assets'/d['file'];a=array.array('f');a.frombytes(cache.read_bytes());stride=d['cols']*d['rows']*3
 for f in range(d['frames']):
  t=f/30;opening=smooth((t-5.35)/.35)*(1-smooth((t-6.60)/.35))if label=='Fold'else smooth((t-.40)/.25)*(1-smooth((t-1.20)/.25))
  if opening<=0:continue
  for row in range(round((d['rows']-1)*.08)+1):
   v=row/(d['rows']-1)
   for col in range(round((d['cols']-1)*.95),d['cols']):
    u=col/(d['cols']-1);w=opening*smooth((u-.95)/.05)*(1-smooth(v/.08));i=f*stride+(row*d['cols']+col)*3;x=a[i]-.012;z=a[i+2]-.012;angle=math.atan2(x,z)-.15*w;radius=math.hypot(x,z)+.003*w;a[i]=.012+radius*math.sin(angle);a[i+2]=.012+radius*math.cos(angle)
 cache.write_bytes(a.tobytes());d['waist_opening']={'maximum_angle_radians':.15,'maximum_radial_ease_m':.003,'region':'outer overlap only; inner wrap stays covered'};path.write_text(json.dumps(d,separators=(',',':')));print('DRESSING_WAIST_OPENING',label,flush=True)
