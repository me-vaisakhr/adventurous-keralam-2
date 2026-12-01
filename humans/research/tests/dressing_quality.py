import json,array,math
from pathlib import Path
R=Path(__file__).resolve().parents[1]/'assets';summary={}
for label in ['Wear','Fold','Unfold']:
 d=json.loads((R/'dressing'/f'{label}.json').read_text());raw=array.array('f');raw.frombytes((R/d['file']).read_bytes());n=d['cols']*d['rows'];stride=n*3;step=max(math.dist(raw[i:i+3],raw[i+stride:i+stride+3])for i in range(0,len(raw)-stride,3));errors=[math.dist(raw[frame*stride+(g['row']*d['cols']+g['col'])*3:frame*stride+(g['row']*d['cols']+g['col'])*3+3],(g['contact'][0],g['contact'][2],-g['contact'][1]))for frame,grips in enumerate(d['grips'])for g in grips];print(label,'max temporal step',step,'max grip error',max(errors),'max radial fit',d['limits']['maximum_radial_fit_m'],flush=True)
 assert step<.10,('Abrupt cloth jump',label,step)
 assert max(errors)<.012,('Hand misses cloth',label,max(errors))
 if (not d.get('posture_roots') or min(d['posture_roots'])>-.01) and max(d.get('leg_lifts',[0]))<.02:assert d['limits']['maximum_radial_fit_m']<.070,('Reject excessive standing clearance correction',label,d['limits'])
 if label!='Wear':
  for f in range(d['frames']):
   extent=max(math.hypot(raw[i]-.012,raw[i+2]-.012)for i in range(f*stride,(f+1)*stride,3));root=d.get('posture_roots',[0]*d['frames'])[f];support=d.get('support_radii',[.245]*d['frames'])[f]
   moving_leg=d.get('leg_lifts',[0]*d['frames'])[f]>.02;limit=.270 if root>-.01 and not moving_leg else max(.270,support+.035)
   assert extent<limit,('Reject garment ballooning beyond posed body support',label,f,extent,limit)
 foot_errors=[]
 for f,pins in enumerate(d.get('foot_pins',[])):
  for pin in pins:
   i=f*stride+(pin['row']*d['cols']+pin['col'])*3;c=pin['contact'];foot_errors.append(math.dist(raw[i:i+3],(c[0],c[2],-c[1])))
 if foot_errors:assert max(foot_errors)<.004,('Cloth loses lifted foot',label,max(foot_errors))
 summary[label]={'max_step_m':step,'max_grip_error_m':max(errors),'max_foot_contact_error_m':max(foot_errors,default=0)}
print('DRESSING_QUALITY_PASS',summary)
