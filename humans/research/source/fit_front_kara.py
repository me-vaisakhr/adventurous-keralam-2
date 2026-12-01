"""Keep the narrow front overlap border outside its supporting cloth layer."""
import bpy,sys,json,array,math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,height,scene,cam=prepare_actor()
for info in json.loads((ROOT/'assets/cloth-clips.json').read_text()):
 if info['label']not in ['Jog','Standing']:continue
 if not info.get('folded'):continue
 cols=info['cols'];rows=info['rows'];inner=info['inner_columns'];stride=cols*rows*3;clip=next(c for c in clips if c['label']==info['label']);outputs={}
 faces=[]
 for r in range(rows-1):
  for c in range(inner):
   a=r*cols+c;b=r*cols+(c+1)%inner;faces.append((a,b,b+cols,a+cols))
 for style,file in info['fold_variants'].items():
  data=array.array('f');data.frombytes((ROOT/'assets'/file).read_bytes());worst=0
  for frame,pose in enumerate(clip['frames'][:-1]):
   apply_pose(rig,pose);bpy.context.view_layer.update();center=rig.pose.bones['pelvis'].head
   points=[Vector((data[frame*stride+i],-data[frame*stride+i+2],data[frame*stride+i+1]))for i in range(0,stride,3)];tree=BVHTree.FromPolygons(points,faces)
   for r in range(rows):
    for c in range(inner,inner+7):
     k=r*cols+c;p=points[k];d=Vector((p.x-center.x,p.y-center.y,0)).normalized();origin=Vector((center.x,center.y,p.z));radius=(p-origin).length
     hit,_,_,travel=tree.ray_cast(origin+d*.7,-d,1.4)
     if hit is None:continue
     lift=max(0,.7-travel+.004-radius);weight=1 if c<inner+2 else .5+.5*math.cos(math.pi*(c-inner-1)/5)
     amount=lift*weight;worst=max(worst,amount);p+=d*amount;i=frame*stride+k*3;data[i:i+3]=array.array('f',(p.x,p.z,-p.y))
  print('FRONT_KARA_LAYER',info['label'],style,'max_lift',worst,flush=True)
  assert worst<.07,'Supporting wrap requires excessive border displacement'
  data[-stride:]=data[:stride];outputs[style]=data
 for style,data in outputs.items():(ROOT/'assets'/info['fold_variants'][style]).write_bytes(data.tobytes())
 (ROOT/'assets'/info['file']).write_bytes(outputs['pouch'].tobytes())
print('FRONT_KARA_LAYER_READY',flush=True)
