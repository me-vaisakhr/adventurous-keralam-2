"""Reject hand intersections with the other arm and any shirt variant."""
import bpy,sys,json,copy
from mathutils import Quaternion
from pathlib import Path
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from shirt_variants import make_shirt_variants
rig,body,shirt,clips,h,scene,cam=prepare_actor();shirts=[shirt,*make_shirt_variants(shirt,rig)]
data=json.loads((R/'assets/standing-gestures.json').read_text());pose=data['ArmsCrossed']['pose'];apply_pose(rig,pose);bpy.context.view_layer.update()
mesh_cache={};face_cache={}
def tree(obj,ids=None):
 if obj.name not in mesh_cache:
  ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get());m=ev.to_mesh();mesh_cache[obj.name]=([p.co.copy()for p in m.vertices],[tuple(p.vertices)for p in m.polygons]);ev.to_mesh_clear()
 v,polys=mesh_cache[obj.name];key=(obj.name,None if ids is None else frozenset(ids))
 if key not in face_cache:face_cache[key]=[p for p in polys if ids is None or all(i in ids for i in p)]
 return BVHTree.FromPolygons(v,face_cache[key])
failures=[]
path=json.loads((R/'assets/crossed-transition.json').read_text())['frames'] if '--transition' in sys.argv else None
for phase in ([i/(2*(len(path)-1)) for i in range(2*len(path)-1)] if path else [1]):
 candidate=copy.deepcopy(pose)
 for name in pose:
  if name.startswith(('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_')):candidate[name]['q']=list(Quaternion(data['Relaxed']['pose'][name]['q']).slerp(Quaternion(pose[name]['q']),phase))
 if path:
  position=phase*(len(path)-1);a=int(position);b=min(a+1,len(path)-1);candidate=copy.deepcopy(path[a])
  for name in candidate:candidate[name]['q']=list(Quaternion(path[a][name]['q']).slerp(Quaternion(path[b][name]['q']),position-a))
 apply_pose(rig,candidate);bpy.context.view_layer.update();mesh_cache.clear()
 for side in ['l','r']:
  opposite='r'if side=='l'else'l'
  def ids_for(names):
   groups={g.index for g in body.vertex_groups if names(g.name)}
   return {v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in groups)>.5}
  hands=ids_for(lambda n:n.endswith('_'+side)and n.startswith(('hand_','index_','middle_','ring_','pinky_','thumb_')))
  other=ids_for(lambda n:n.endswith('_'+opposite)and n.startswith(('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_')))
  finger_trees={}
  for finger in ['thumb','index','middle','ring','pinky']:
   groups={g.index for g in body.vertex_groups if g.name.startswith(finger+'_')and g.name.endswith('_'+side)};eligible={v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in groups)>.65};finger_trees[finger]=tree(body,eligible)
  names=list(finger_trees)
  for a in range(len(names)):
   for b in range(a+1,len(names)):
    count=len(finger_trees[names[a]].overlap(finger_trees[names[b]]))
    if count:failures.append((phase,side,names[a],names[b],count));print('FINGER_INTERSECTION',phase,side,names[a],names[b],count,flush=True)
  if "--fingers-only" in sys.argv:continue
  handtree=tree(body,hands)
  for name,target in [('opposite-arm',tree(body,other)),*[(s.name,tree(s))for s in shirts]]:
   count=len(handtree.overlap(target));print('CROSSED_SURFACE',phase,side,name,count,flush=True) if count or phase==1 else None
   if count:failures.append((phase,side,name,count))
assert not failures,('Hand surface intersections',failures)
print('CROSSED_SURFACE_CONTACTS_PASS',flush=True)
