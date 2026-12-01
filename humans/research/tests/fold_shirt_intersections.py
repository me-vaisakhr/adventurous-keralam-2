"""Test both fastening and raised-fold edges against the actual animated shirt surface."""
import bpy,sys,json,array
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from shirt_front_tuck import tuck_shirt_front
rig,body,shirt,clips,height,scene,cam=prepare_actor()
tuck_shirt_front(shirt)
clip=next(c for c in clips if c['label']=='Jog');info=next(c for c in json.loads((ROOT/'assets/cloth-clips.json').read_text())if c['label']=='Jog')
data=array.array('f');data.frombytes((ROOT/'assets'/info['file']).read_bytes());cols=info['cols'];rows=info['rows'];inner=info['inner_columns'];stride=cols*rows*3
hits=[]
for frame,pose in enumerate(clip['frames']):
 apply_pose(rig,pose);bpy.context.view_layer.update();ev=shirt.evaluated_get(bpy.context.evaluated_depsgraph_get())
 tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons])
 def point(row,col):
  i=frame*stride+(row*cols+col)*3;return Vector((data[i],-data[i+2],data[i+1]))
 for row in range(rows):
  for col in range(cols):
   p=point(row,col)
   for rr,cc in [(row+1,col),(row,col+1)]:
    if rr>=rows or cc>=cols or (col==inner-1 and cc==inner):continue
    q=point(rr,cc);d=q-p
    if d.length<.0001:continue
    hit,_,_,distance=tree.ray_cast(p+d.normalized()*.00005,d.normalized(),d.length-.0001)
    if hit is not None:hits.append((frame,row,col,rr,cc))
print('FOLDED_CLOTH_SHIRT_EDGE_INTERSECTIONS',len(hits),'examples',hits[:12],flush=True)
assert not hits,'Folded waist or returned panel cuts across the shirt mesh'
print('FOLD_SHIRT_INTERSECTION_PASS',flush=True)
