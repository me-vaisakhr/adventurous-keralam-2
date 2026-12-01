"""Check the actual rendered cloth triangles around the dressed upper thigh band."""
import bpy,sys,json,array,math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor();failures=[]
for label in ['Chair','Floor','Jump','Vault']:
 clip=next(c for c in clips if c['label']==label)
 for mode in ['long','folded']:
  c=json.loads((R/'assets/wardrobe'/f'{label}-{mode}.json').read_text());a=array.array('f');a.frombytes((R/'assets'/c['file']).read_bytes());cols=c['cols'];rows=c['rows'];inner=c.get('inner_columns',0);faces=[]
  for row in range(rows-1):
   for col in range(cols-1):
    if inner and col==inner-1:continue
    i=row*cols+col;j=i+1;faces.extend([(i,j,j+cols),(i,j+cols,i+cols)])
   if inner:
    i=row*cols+inner-1;j=row*cols;faces.extend([(i,j,j+cols),(i,j+cols,i+cols)])
  misses=0;total=0
  # Neutral endpoints reproduce the recorded unrecovered opening, without
  # demanding a radial waist plane through acrobatic bent thighs.
  for f in [0,c['frames']-1]if label!='Floor'else[0]:
   apply_pose(rig,clip['frames'][f]);bpy.context.view_layer.update();center=rig.pose.bones['pelvis'].head.copy();s=cols*rows*3;pts=[Vector((a[f*s+i],-a[f*s+i+2],a[f*s+i+1]))for i in range(0,s,3)];tree=BVHTree.FromPolygons(pts,faces)
   for zoff in [.08,.16,.24]:
    origin=center-Vector((0,0,zoff))
    for k in range(32):
     d=Vector((math.sin(k*math.tau/32),math.cos(k*math.tau/32),0));hit,_,_,dist=tree.ray_cast(origin,d,.55);total+=1
     if hit is None:misses+=1
  print('WAIST_COVERAGE',label,mode,'missing',misses,'of',total,flush=True)
  if misses:failures.append((label,mode,misses))
assert not failures,('Visible open wrap at neutral endpoints',failures)
print('WAIST_COVERAGE_PASS',flush=True)
