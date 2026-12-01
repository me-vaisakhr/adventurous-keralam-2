"""Upper thighs must stay covered from low front, side and rear views."""
import bpy,sys,json,array
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor();standing=next(c for c in clips if c['label']=='Standing')['frames'][0];apply_pose(rig,standing);bpy.context.view_layer.update();neutral=[v.co.copy()for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices]
thigh_groups={g.index for g in body.vertex_groups if g.name in ['thigh_l','thigh_r']};ids=[v.index for v in body.data.vertices if .65<neutral[v.index].z<.90 and sum(g.weight for g in v.groups if g.group in thigh_groups)>.65][::3];failures=[]
for mode in ['long','folded']:
 c=json.loads((R/'assets/seated-capture'/f'Floor-{mode}.json').read_text());pose=json.loads((R/'assets/seated-capture'/f'pose-{mode}.json').read_text())['pose'];apply_pose(rig,pose);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());skin=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(f.vertices)for f in ev.data.polygons]);data=array.array('f');data.frombytes((R/'assets'/c['file']).read_bytes());cols=c['cols'];rows=c['rows'];points=[Vector((data[i],-data[i+2],data[i+1]))for i in range(0,rows*cols*3,3)];faces=[]
 for row in range(rows-1):
  for col in range(cols-1):
   k=row*cols+col;faces.extend([(k,k+1,k+1+cols),(k,k+1+cols,k+cols)])
 cloth=BVHTree.FromPolygons(points,faces);bad=[];visible=0
 for camera in [Vector((0,-1,.035)),Vector((1,0,.035)),Vector((-1,0,.035)),Vector((0,1,.035)),Vector((.8,-.8,.035))]:
  for i in ids:
   p=ev.data.vertices[i].co;direction=(p-camera).normalized();hit,_,_,distance=skin.ray_cast(camera,direction,2)
   if hit is None or(hit-p).length>.012:continue
   visible+=1;fabric,_,_,fabric_distance=cloth.ray_cast(camera,direction,2)
   if fabric is None or fabric_distance>distance-.001:bad.append((i,list(camera),list(p)))
 print('LOW_VIEW_COVERAGE',mode,'visible thigh samples',visible,'exposed',len(bad),'examples',bad[:3],flush=True);failures.extend((mode,b)for b in bad)
assert not failures,'Upper thighs exposed from low camera views'
print('SEATED_LOW_VIEW_COVERAGE_PASS',flush=True)
