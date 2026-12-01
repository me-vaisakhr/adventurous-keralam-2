import bpy,sys,json,array
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,height,scene,cam=prepare_actor();pose=next(c for c in clips if c['label']=='Standing')['frames'][0];apply_pose(rig,pose);bpy.context.view_layer.update()
ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());hand_groups={g.index for g in body.vertex_groups if g.name.startswith(('hand_','index_','middle_','ring_','pinky_','thumb_'))}
hands=[v.co.copy()for v in ev.data.vertices if sum(g.weight for g in v.groups if g.group in hand_groups)>.7];assert len(hands)>100
info=next(c for c in json.loads((ROOT/'assets/cloth-clips.json').read_text())if c['label']=='Standing');cols=info['cols'];rows=info['rows'];faces=[]
for row in range(rows-1):
 for col in range(cols-1):
  if col==64:continue
  a=row*cols+col;faces.append((a,a+1,a+1+cols,a+cols))
 a=row*cols+64;b=row*cols;faces.append((a,b,b+cols,a+cols))
for style,file in info['fold_variants'].items():
 values=array.array('f');values.frombytes((ROOT/'assets'/file).read_bytes());points=[Vector((values[i],-values[i+2],values[i+1]))for i in range(0,cols*rows*3,3)];tree=BVHTree.FromPolygons(points,faces)
 minimum=min(tree.find_nearest(p)[3]for p in hands)
 print('STANDING_HAND_CLEARANCE',style,minimum,flush=True)
 assert minimum>.008,(style,'Garment touches fingers or palm',minimum)
print('STANDING_HAND_CLEARANCE_PASS',flush=True)
