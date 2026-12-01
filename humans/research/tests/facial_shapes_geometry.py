import bpy,sys,math
from pathlib import Path
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from facial_shapes import add_facial_shapes
rig,body,shirt,clips,h,scene,cam=prepare_actor();eyes=bpy.data.objects['Eyes'];brows=bpy.data.objects['Brows'];report=add_facial_shapes(body,eyes,brows)
for b in rig.pose.bones:b.matrix_basis=Matrix.Identity(4)
bpy.context.view_layer.update()
for key in body.data.shape_keys.key_blocks:
 for i,v in enumerate(key.data):
  if body.data.vertices[i].co.z<1.40:assert(v.co-body.data.vertices[i].co).length<1e-8,'Face morph changed the body or hands'
def tree(obj):
 ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get());m=ev.to_mesh();result=BVHTree.FromPolygons([v.co.copy()for v in m.vertices],[list(p.vertices)for p in m.polygons]);ev.to_mesh_clear();return result
body.data.shape_keys.key_blocks['BrowSoft'].value=.32;body.data.shape_keys.key_blocks['MouthSoft'].value=.16
for closed in [0,1]:
 body.data.shape_keys.key_blocks['BlinkLeft'].value=closed;body.data.shape_keys.key_blocks['BlinkRight'].value=closed;bpy.context.view_layer.update();skin=tree(body);eye=tree(eyes);covered=0;tested=0
 for center in report['eye_centers'].values():
  for dx in [-.003,0,.003]:
   for dz in [-.003,0,.003]:
    origin=Vector((center[0]+dx,-.5,center[2]+dz));e,_,_,ed=eye.ray_cast(origin,Vector((0,1,0)),1);s,_,_,sd=skin.ray_cast(origin,Vector((0,1,0)),1)
    if e is not None:tested+=1;covered+=int(s is not None and sd<ed)
 print('LID_COVERAGE',closed,covered,tested,flush=True)
 if closed:assert tested>=12 and covered==tested,'Closed eyelids leave the central eyeballs exposed'
 else:assert covered<tested/2,'Neutral face has permanently closed eyes'
print('FACIAL_SHAPES_GEOMETRY_PASS',flush=True)
