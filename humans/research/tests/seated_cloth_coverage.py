import bpy,sys,json,array
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,s,camera=prepare_actor();clip=next(c for c in clips if c['label']=='Floor');f=round(.85*(len(clip['frames'])-1));apply_pose(rig,clip['frames'][f]);bpy.context.view_layer.update()
ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());skin_tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons])
for mode in (['long','folded']if '--both'in sys.argv else ['long']):
 folder='seated-capture'if '--captured'in sys.argv else 'projected-pilots'if '--projected'in sys.argv else 'tailored-pilots'if '--tailored'in sys.argv else 'static-calibrated'if '--calibrated'in sys.argv else 'hem-pilots'if '--hem-pilot'in sys.argv else 'static-pilots'if '--static-drape'in sys.argv else 'drape-pilots'if '--drape-pilot'in sys.argv and mode=='long'else 'physics-pilots'if '--physics-pilot'in sys.argv and mode=='long'else 'wardrobe';c=json.loads((R/'assets'/folder/f'Floor-{mode}.json').read_text());data=array.array('f');data.frombytes((R/'assets'/c['file']).read_bytes());cols=c['cols'];rows=c['rows'];inner=c.get('inner_columns',0);stride=cols*rows*3;pts=[Vector((data[f*stride+i],-data[f*stride+i+2],data[f*stride+i+1]))for i in range(0,stride,3)];faces=[]
 for row in range(rows-1):
  for col in range(cols-1):
   if inner and col==inner-1:continue
   a=row*cols+col;faces.extend([(a,a+1,a+1+cols),(a,a+1+cols,a+cols)])
  if inner:
   a=row*cols+inner-1;b=row*cols;faces.extend([(a,b,b+cols),(a,b+cols,a+cols)])
 if '--captured'in sys.argv:
  apply_pose(rig,json.loads((R/'assets/seated-capture'/f'pose-{mode}.json').read_text())['pose']);bpy.context.view_layer.update()
  ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());skin_tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons])
 tree=BVHTree.FromPolygons(pts,faces)
 for side in ['l','r']:
  hip=rig.pose.bones['thigh_'+side].head;knee=rig.pose.bones['calf_'+side].head
  # A knee-length folded hem can leave the kneecap visible; its upper thigh must remain covered.
  for t in ([.35,.65,.80]if mode=='folded'else [.35,.65,.95]):
   p=hip.lerp(knee,t);hit,_,_,_=tree.ray_cast(Vector((p.x,p.y,.65)),Vector((0,0,-1)),.65);print('SEATED_COVERAGE',mode,side,t,'cloth_z',hit.z if hit else None,'bone_z',p.z,flush=True);assert hit is not None and hit.z>p.z+.025,'Thigh or knee exposed above mundu'
 if mode=='long':
  for side in ['l','r']:
   knee=rig.pose.bones['calf_'+side].head;ankle=rig.pose.bones['foot_'+side].head
   for t in [.25,.6,.85]:
    p=knee.lerp(ankle,t);hit,_,_,_=tree.ray_cast(Vector((p.x,p.y,.65)),Vector((0,0,-1)),.65);print('SHIN_COVERAGE',side,t,hit.z if hit else None,flush=True);assert hit is not None and hit.z>p.z+.020,'Full-length mundu exposes crossed shins'
    for direction in [Vector((0,-1,.25)),Vector((.7,-.7,.25)),Vector((-.7,-.7,.25))]:
     origin=p+direction;ray=-direction.normalized();skin,_,_,skin_distance=skin_tree.ray_cast(origin,ray,1.5);fabric,_,_,cloth_distance=tree.ray_cast(origin,ray,1.5);print('SHIN_VISIBILITY',side,t,'skin',skin_distance,'cloth',cloth_distance,flush=True);assert skin is None or(fabric is not None and cloth_distance<skin_distance-.001),'Crossed shin is visible from the game camera'
print('SEATED_CLOTH_COVERAGE_PASS',flush=True)
