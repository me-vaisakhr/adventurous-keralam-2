import bpy,sys,json,array
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor();pose=next(c for c in clips if c['label']=='Standing')['frames'][0];apply_pose(rig,pose);bpy.context.view_layer.update();ev=shirt.evaluated_get(bpy.context.evaluated_depsgraph_get());tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(f.vertices)for f in ev.data.polygons]);root=rig.pose.bones['pelvis'].head
for folder in ['wardrobe','physical-contacts']:
 c=json.loads((R/'assets'/folder/'Standing-long.json').read_text());a=array.array('f');a.frombytes((R/'assets'/c['file']).read_bytes());bad=[];tested=0
 for k in range(c['cols']*3):
  p=Vector((a[k*3],-a[k*3+2],a[k*3+1]));origin=Vector((root.x,root.y,p.z));direction=p-origin
  if direction.length<.01:continue
  distance=direction.length;hit,_,_,shirt_distance=tree.ray_cast(origin,direction.normalized(),.7)
  if hit is not None:
   tested+=1
   if distance>shirt_distance-.002:bad.append(distance-shirt_distance)
 print('WAIST_LAYERING',folder,'covered samples',tested,'outside shirt',len(bad),'maximum m',max(bad,default=0),flush=True)
