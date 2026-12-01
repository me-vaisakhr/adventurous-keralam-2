"""Maintain material ordering in overlapping wraps and returned fold layers.

Only nearby lower garment layers constrain a vertex; no convex body envelope is
used. Preserve active grips and leave the hanging panels' inertia intact.
"""
import sys,array,json,math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1]
for label in ['Fold','Unfold']:
 p=R/'assets/dressing'/f'{label}.json';d=json.loads(p.read_text());cache=R/'assets'/d['file'];a=array.array('f');a.frombytes(cache.read_bytes());g=json.loads((R/'assets/dressing-guides'/f'{label}.json').read_text());guide=array.array('f');guide.frombytes((R/'assets'/g['file']).read_bytes());cols=d['cols'];rows=d['rows'];n=cols*rows;stride=n*3;faces=[(r*cols+c,r*cols+c+1,(r+1)*cols+c+1,(r+1)*cols+c)for r in range(rows-1)for c in range(cols-1)];maximum=0;changed=0
 for f in range(d['frames']):
  points=[Vector(a[i:i+3])for i in range(f*stride,(f+1)*stride,3)];held={x['row']*cols+x['col']for x in d['grips'][f]+d.get('foot_pins',[[]for _ in range(d['frames'])])[f]};pivots=[]
  for c in range(cols):
   gc=round(c/(cols-1)*(g['cols']-1));pivot=min(range(g['rows']),key=lambda r:guide[(f*g['cols']*g['rows']+r*g['cols']+gc)*3+1]);pivots.append(pivot/(g['rows']-1))
  ranks=[(1 if c/(cols-1)>math.tau/(math.tau+1.5)else 0)+(2 if r/(rows-1)>pivots[c]+.012 else 0)for r in range(rows)for c in range(cols)];trees=[]
  for rank in range(4):
   if trees:
    for i,point in enumerate(points):
     if ranks[i]!=rank or i in held or i<2*cols:continue
     x=point.x-.012;z=point.z-.012;radius=math.hypot(x,z)
     if radius<.02:continue
     direction=Vector((x/radius,0,z/radius));origin=Vector((.012,point.y,.012))+direction*.7;target=radius
     for tree in trees:
      hit,_,_,distance=tree.ray_cast(origin,-direction,.7)
      if hit is None:continue
      lower=.7-distance;desired=lower+.0035
      if 0<desired-radius<.025:target=max(target,desired)
     moving=d.get('leg_lifts',[0]*d['frames'])[f]>.02;limit=max(.269,d['support_radii'][f]+.034)if moving else .269;target=min(target,limit)
     if target>radius:
      maximum=max(maximum,target-radius);changed+=1;point+=direction*(target-radius)
   layer_faces=[face for face in faces if all(ranks[i]==rank for i in face)]
   if layer_faces:trees.append(BVHTree.FromPolygons(points,layer_faces))
  for i,point in enumerate(points):
   offset=f*stride+i*3;a[offset:offset+3]=array.array('f',point)
 cache.write_bytes(a.tobytes());d['material_layer_clearance']={'gap_m':.0035,'maximum_correction_m':maximum,'corrected_vertex_samples':changed,'active_anchors_preserved':True,'method':'nearby lower garment surfaces only'};p.write_text(json.dumps(d,separators=(',',':')));print('DRESSING_LAYER_SEPARATION',label,d['material_layer_clearance'],flush=True)
