"""Retain sheet construction while allowing directional cotton settling.

Free panels can lag tangentially and vertically; radial puffing is constrained.
Waist and active hand/foot contacts remain attached.
"""
from pathlib import Path
import json,array,math,shutil
R=Path(__file__).resolve().parents[1]
for label in ['Wear','Fold','Unfold']:
 p=R/'assets/dressing'/f'{label}.json';d=json.loads(p.read_text());g=json.loads((R/'assets/dressing-guides'/f'{label}.json').read_text());raw=array.array('f');raw.frombytes((R/'assets'/d['file']).read_bytes());guide=array.array('f');guide.frombytes((R/'assets'/g['file']).read_bytes());gc=g['cols'];gr=g['rows'];n=d['cols']*d['rows'];stride=n*3;max_change=0
 for f in range(d['frames']):
  anchors=d['grips'][f]+d.get('foot_pins',[[] for _ in range(d['frames'])])[f];held={v['row']*d['cols']+v['col']for v in anchors}
  for row in range(d['rows']):
   y=row/(d['rows']-1)*(gr-1);j=int(y);k=min(j+1,gr-1);fy=y-j
   for col in range(d['cols']):
    i=row*d['cols']+col
    if i in held:continue
    x=col/(d['cols']-1)*(gc-1);a=int(x);b=min(a+1,gc-1);fx=x-a;target=[]
    for axis in range(3):
     lo=guide[(f*gc*gr+j*gc+a)*3+axis]*(1-fx)+guide[(f*gc*gr+j*gc+b)*3+axis]*fx;hi=guide[(f*gc*gr+k*gc+a)*3+axis]*(1-fx)+guide[(f*gc*gr+k*gc+b)*3+axis]*fx;target.append(lo*(1-fy)+hi*fy)
    offset=f*stride+i*3;delta=[raw[offset+axis]-target[axis]for axis in range(3)];dist=math.sqrt(sum(v*v for v in delta));max_change=max(max_change,dist)
    free=min(1,row/max(1,(d['rows']-1)*.25))
    if anchors:free*=min(1,min(math.hypot(row-v['row'],col-v['col'])/4 for v in anchors))
    rx=target[0]-.012;rz=target[2]-.012;length=max(.0001,math.hypot(rx,rz));rx/=length;rz/=length
    normal=delta[0]*rx+delta[2]*rz;tangent=-delta[0]*rz+delta[2]*rx
    normal=max(-.002,min(.004,normal))*free;tangent=max(-.020,min(.020,tangent))*free;vertical=max(-.030,min(.018,delta[1]))*free
    raw[offset]=target[0]+normal*rx-tangent*rz;raw[offset+1]=target[1]+vertical;raw[offset+2]=target[2]+normal*rz+tangent*rx

 cache=R/'assets'/d['file'];shutil.copy2(cache,cache.with_suffix('.unbounded.bin'));cache.write_bytes(raw.tobytes());d['secondary_motion']={'maximum_radial_offset_m':.004,'maximum_tangential_offset_m':.020,'maximum_downward_offset_m':.030,'maximum_upward_offset_m':.018,'maximum_unbounded_offset_m':max_change,'purpose':'Loose cotton panels retain gravity and inertia; radial puffing is constrained; waist and hand/foot anchors stay attached'};d['solver']='Authored material sheet with bounded offline cotton secondary motion';p.write_text(json.dumps(d,separators=(',',':')));print('BOUNDED_DRESSING',label,round(max_change,4))
