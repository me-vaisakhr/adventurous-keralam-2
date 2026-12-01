"""Establish gluteal floor support while keeping the ankles planted."""
import bpy,sys,json,copy,hashlib
from pathlib import Path
from mathutils import Vector
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from motion_ik import solve_limb,capture
rig,body,shirt,clips,h,scene,cam=prepare_actor();apply_pose(rig,next(c for c in clips if c['label']=='Standing')['frames'][0]);bpy.context.view_layer.update()
neutral=[v.co.copy()for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices];seat=[i for i,p in enumerate(neutral)if .77<p.z<.96 and abs(p.x)<.18 and p.y>.025]
raw=json.loads((R/'assets/seated-contact-base.json').read_text());base=raw['pose'];pose=copy.deepcopy(base);apply_pose(rig,pose);bpy.context.view_layer.update();feet={s:(rig.pose.bones['foot_'+s].head.copy(),rig.pose.bones['foot_'+s].matrix.to_quaternion())for s in ['l','r']}
for iteration in range(12):
 ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());heights=sorted(ev.data.vertices[i].co.z for i in seat);gap=heights[7]-.012
 print('SEAT_SUPPORT_FIT',iteration,'seat_min',heights[0],'seat_eighth',heights[7],'body_min',min(v.co.z for v in ev.data.vertices),flush=True)
 if abs(gap)<.0004:break
 knees={s:rig.pose.bones['calf_'+s].head.copy()-Vector((0,0,gap))for s in ['l','r']};pelvis=rig.pose.bones['pelvis'];m=pelvis.matrix.copy();m.translation.z-=gap;pelvis.matrix=m;bpy.context.view_layer.update();capture(pose,[pelvis])
 for s in ['l','r']:capture(pose,solve_limb(rig,'thigh_'+s,'calf_'+s,'foot_'+s,feet[s][0],knees[s],feet[s][1],history={},transport_twist=True))
 bpy.context.view_layer.update()
ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());assert min(v.co.z for v in ev.data.vertices)>=-.001,'Floor support makes another body part penetrate the mat'
assert sum(ev.data.vertices[i].co.z<=.015 for i in seat)>=8,'No seated support patch'
names=['pelvis','thigh_l','calf_l','foot_l','thigh_r','calf_r','foot_r'];out={'input_pose_digest':hashlib.sha256(json.dumps(base,sort_keys=True,separators=(',',':')).encode()).hexdigest(),'bones':{n:pose[n]for n in names},'seat_min_m':min(ev.data.vertices[i].co.z for i in seat),'source_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest()};(R/'assets/seated-floor-support.json').write_text(json.dumps(out,indent=2));(R/'assets/seated-supported-candidate.json').write_text(json.dumps({'pose':pose},indent=2));print('SEATED_FLOOR_SUPPORT_FIT_READY',flush=True)
