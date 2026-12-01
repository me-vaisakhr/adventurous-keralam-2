"""Fit an open, supported crossed hand pose against evaluated garment surfaces."""
import bpy,sys,json,copy,math
from pathlib import Path
from mathutils import Vector,Quaternion,Matrix
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose,frame_axes
from motion_ik import solve_limb,capture
from shirt_variants import make_shirt_variants
def setup():
 rig,body,shirt,clips,h,scene,cam=prepare_actor();shirts=[shirt,*make_shirt_variants(shirt,rig)];data=json.loads((R/'assets/standing-gestures.json').read_text());pose=copy.deepcopy(json.loads((R/'source/crossed-fit-input.json').read_text())['ArmsCrossed']['pose']);standing=next(c for c in clips if c['label']=='Standing')['frames'][0]
 def tree(obj,ids=None):
  ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get());m=ev.to_mesh();v=[p.co.copy()for p in m.vertices];f=[list(p.vertices)for p in m.polygons if ids is None or all(i in ids for i in p.vertices)];out=BVHTree.FromPolygons(v,f);ev.to_mesh_clear();return out,v
 
 def groupids(side,prefix):
  groups={g.index for g in body.vertex_groups if g.name.endswith('_'+side)and g.name.startswith(prefix)}
  return {v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in groups)>.5}
 # Obtain anatomical palm axes before posing, with all fingers softly extended.
 apply_pose(rig,standing);bpy.context.view_layer.update();align={}
 for side in ['l','r']:
  hand=rig.pose.bones['hand_'+side];direction=rig.pose.bones['middle_01_'+side].head-hand.head;width=rig.pose.bones['index_01_'+side].head-rig.pose.bones['pinky_01_'+side].head;normal=direction.cross(width)*(-1 if side=='l'else 1);align[side]=frame_axes(direction,normal).inverted()@hand.matrix.to_quaternion()
 for n in pose:
  if n.startswith(('index_','middle_','ring_','pinky_','thumb_')):
   q=Quaternion(standing[n]['q']);pose[n]['q']=list(Quaternion(q.axis,(math.radians({'01':24,'02':32,'03':16}[n.split('_')[1]]) if not n.startswith('thumb_') else q.angle)))
 return locals()

if __name__=="__main__":
 globals().update(setup())
 for side,sign in [('l',1),('r',-1)]:
  opposite='r'if side=='l'else'l';hands=groupids(side,('hand_','index_','middle_','ring_','pinky_','thumb_'));other=groupids(opposite,('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_'));base=copy.deepcopy(pose);best=None
  for depth in ([.060] if side=='l' else [.15,.35,.55,.75,.95,1.15,1.35]):
   for lateral in ([.10] if side=='l' else [-.15,0,.15]):
    candidate=copy.deepcopy(base);apply_pose(rig,candidate)
    if side=='l':
     target=Vector((-.10,-.245,1.205));pole=Vector((.23,-.13,1.10));q=frame_axes(Vector((-1,.12,.05)),Vector((0,-1,0)))@align[side]
     capture(candidate,solve_limb(rig,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,target,pole,q,history={},transport_twist=True));bpy.context.view_layer.update()
    else:
     # Keep the supporting upper arm and elbow still. Only orient the palm
     # toward the opposite sleeve, rather than moving the arm out from under it.
     hand=rig.pose.bones['hand_r'];target=hand.head.copy();q=frame_axes(Vector((1,depth,.05)),Vector((0,-1,lateral)))@align[side];hand.matrix=Matrix.LocRotScale(target,q,Vector((1,1,1)));bpy.context.view_layer.update();capture(candidate,[hand])
    hand=rig.pose.bones['hand_'+side];direction=rig.pose.bones['middle_01_'+side].head-hand.head;width=rig.pose.bones['index_01_'+side].head-rig.pose.bones['pinky_01_'+side].head;normal=direction.cross(width).normalized()*(-1 if side=='l'else 1);thumb_target=rig.pose.bones['index_02_'+side].head+normal*.045
    for attempt in range(14):
     for joint in ['01','02','03']:
      bone=rig.pose.bones['thumb_'+joint+'_'+side];a=rig.pose.bones['thumb_03_'+side].tail-bone.head;b=thumb_target-bone.head
      if min(a.length,b.length)<1e-6:continue
      delta=a.normalized().rotation_difference(b.normalized());dq=Quaternion(delta.axis,min(delta.angle,math.radians(5)));bone.matrix=Matrix.LocRotScale(bone.head.copy(),dq@bone.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(candidate,[bone])
    ht,points=tree(body,hands);ot,_=tree(body,other);targets=[ot,*[tree(s)[0]for s in shirts]];counts=[len(ht.overlap(t))for t in targets]
    finger_trees=[]
    for finger in ['thumb','index','middle','ring','pinky']:
     groups={g.index for g in body.vertex_groups if g.name.startswith(finger+'_')and g.name.endswith('_'+side)};eligible={v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in groups)>.65};finger_trees.append(tree(body,eligible)[0])
    counts.append(sum(len(finger_trees[a].overlap(finger_trees[b]))for a in range(5)for b in range(a+1,5)))
    garment=shirt.evaluated_get(bpy.context.evaluated_depsgraph_get());groups={g.index for g in shirt.vertex_groups if g.name in ['upperarm_'+opposite,'lowerarm_'+opposite]};eligible={v.index for v in garment.data.vertices if sum(g.weight for g in v.groups if g.group in groups)>.4};surface,_=tree(shirt,eligible);gap=min(surface.find_nearest(points[i])[3]for i in hands)
    score=sum(counts)*10+abs(gap-.004)*100+depth*.05
    if best is None or score<best[0]:best=(score,candidate,counts,gap,list(target))
  print('CROSSED_HAND_FIT',side,best[2:],flush=True);assert not any(best[2]),('Unresolved crossed-hand intersections',side,best[2]);assert best[3]<.010,('Hand floats away from sleeve',side,best[3]);pose=best[1]
 data['ArmsCrossed']['pose']=pose;data['ArmsCrossed']['surface_fit_revision']=16
 (R/'assets/standing-gestures.json').write_text(json.dumps(data,separators=(',',':')))
 print('CROSSED_HAND_REFINED',flush=True)
