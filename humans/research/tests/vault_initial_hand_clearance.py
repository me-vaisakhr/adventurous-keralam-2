"""Hands must begin outside the dressed wrap, not trapped inside its volume."""
import bpy,sys,json,array
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,s,c=prepare_actor();clip=json.loads((R/'assets/contact-vault-motion.json').read_text());standing=next(x for x in clips if x['label']=='Standing')['frames'][0];apply_pose(rig,standing);bpy.context.view_layer.update();neutral=rig.pose.bones['pelvis'].matrix.copy();apply_pose(rig,clip['frames'][0]);bpy.context.view_layer.update();delta=rig.pose.bones['pelvis'].matrix@neutral.inverted();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());hands={g.index for g in body.vertex_groups if g.name.startswith(('hand_','thumb_','index_','middle_','ring_','pinky_'))};ids=[v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in hands)>.5];profile=json.loads((R/'assets/physical-contacts/Standing-long.json').read_text());raw=array.array('f');raw.frombytes((R/'assets'/profile['file']).read_bytes());cols=profile['cols'];rows=profile['rows'];points=[delta@Vector((raw[i],-raw[i+2],raw[i+1]))for i in range(0,cols*rows*3,3)];faces=[]
for row in range(rows-1):
 for col in range(cols-1):
  k=row*cols+col;faces.extend([(k,k+1,k+1+cols),(k,k+1+cols,k+cols)])
tree=BVHTree.FromPolygons(points,faces);center=rig.pose.bones['pelvis'].head;trapped=[]
for i in ids:
 p=ev.data.vertices[i].co
 if p.z>.94 or p.z<.18:continue
 direction=Vector((p.x-center.x,p.y-center.y,0)).normalized();hit,_,_,distance=tree.ray_cast(p+direction*.0001,direction,.20)
 if hit is not None:trapped.append((i,distance))
print('INITIAL_HANDS_ENCLOSED_BY_CLOTH',len(trapped),trapped[:6],flush=True);assert not trapped,'Starting with hands inside the wrap snags and lifts the garment';print('VAULT_INITIAL_HAND_CLEARANCE_PASS',flush=True)
