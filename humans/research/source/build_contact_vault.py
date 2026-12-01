"""Obstacle-aware vault correction; existing source animations stay intact."""
import bpy,sys,json,copy,math
from pathlib import Path
from mathutils import Vector,Quaternion,Matrix
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose,frame_axes
from motion_ik import solve_limb,capture
from contact_activities import interpolate
rig,body,shirt,clips,h,scene,cam=prepare_actor();clip=copy.deepcopy(next(c for c in clips if c['label']=='Vault'));standing=next(c for c in clips if c['label']=='Standing')['frames'][0];apply_pose(rig,standing);bpy.context.view_layer.update();hand=rig.pose.bones['hand_l'];direction=rig.pose.bones['middle_01_l'].head-hand.head;width=rig.pose.bones['index_01_l'].head-rig.pose.bones['pinky_01_l'].head;up=-direction.cross(width);alignment=frame_axes(direction,up).inverted()@hand.matrix.to_quaternion();palm_offset=hand.matrix.to_quaternion().inverted()@(direction*.6);flat=frame_axes(Vector((0,-1,0)),Vector((0,0,1)))@alignment;palm_group=body.vertex_groups['hand_l'].index;palm_ids=[v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group==palm_group)>.75];digits={f:[v.index for v in body.data.vertices if sum(g.weight for g in v.groups if body.vertex_groups[g.group].name.startswith(f+'_')and body.vertex_groups[g.group].name.endswith('_l'))>.35]for f in ['index','middle','ring','pinky','thumb']}
def smooth(t):t=max(0,min(1,t));return t*t*t*(10+t*(-15+6*t))
def point_at(fraction,bone):
 pose=clip['frames'][round(fraction*(len(clip['frames'])-1))];apply_pose(rig,pose);bpy.context.view_layer.update();return rig.pose.bones[bone].head.copy()
keys={
 'l':[(0,point_at(0,'calf_l')),(.12,point_at(.12,'calf_l')),(.22,Vector((.26,.36,.65))),(.265,Vector((.30,.35,1.05))),(.31,Vector((.35,.20,1.0))),(.40,Vector((.22,-.40,.95))),(.58,point_at(.58,'calf_l')),(.78,point_at(.78,'calf_l')),(1,point_at(1,'calf_l'))],
 'r':[(0,point_at(0,'calf_r')),(.12,point_at(.12,'calf_r')),(.22,Vector((-.24,.43,.60))),(.28,Vector((-.30,.38,1.0))),(.35,Vector((-.30,.20,1.10))),(.42,Vector((-.28,-.03,1.0))),(.58,point_at(.58,'calf_r')),(.78,point_at(.78,'calf_r')),(1,point_at(1,'calf_r'))]}
keys={s:[(t,{'p':v})for t,v in values]for s,values in keys.items()};left_start=point_at(.22,'foot_l');left_end=point_at(.31,'foot_l');left_end.z-=.06;exit_start=point_at(.35,'foot_l');exit_start.z-=.06;exit_end=point_at(.46,'foot_l');exit_lift=Vector((.10,-.60,.84));history={'__rate':math.radians(8),'__parallel':True};new=[]
for frame,original in enumerate(clip['frames']):
 t=frame/(len(clip['frames'])-1);pose=copy.deepcopy(original);apply_pose(rig,pose);bpy.context.view_layer.update();feet={s:(rig.pose.bones['foot_'+s].head.copy(),rig.pose.bones['foot_'+s].matrix.to_quaternion())for s in ['l','r']};old_hand=rig.pose.bones['hand_l'].head.copy();old_q=rig.pose.bones['hand_l'].matrix.to_quaternion();lift=.06*smooth((t-.12)/.10)*(1-smooth((t-.58)/.16));pelvis=rig.pose.bones['pelvis'];m=pelvis.matrix.copy();forward=.18*smooth((t-.32)/.10)*(1-smooth((t-.50)/.08));m.translation.z+=lift;m.translation.y-=forward;pelvis.matrix=m;bpy.context.view_layer.update();capture(pose,[pelvis])
 if .22<t<.31:
  if t<=.265:
   u=smooth((t-.22)/.045);lifted=left_start.copy();lifted.z=.90;point=left_start.lerp(lifted,u);point.y=left_start.y+.04*smooth((t-.22)/.02)
  else:
   u=smooth((t-.265)/.045);lifted=left_start.copy();lifted.z=.90;lifted.y+=.04;point=lifted.lerp(left_end,u)
  feet['l']=(point,feet['l'][1])
 if .31<=t<=.35:feet['l']=(feet['l'][0]-Vector((0,0,.06)),feet['l'][1])
 elif .35<t<.39:feet['l']=(exit_start.lerp(exit_lift,smooth((t-.35)/.04)),feet['l'][1])
 elif .39<=t<.46:feet['l']=(exit_lift.lerp(exit_end,smooth((t-.39)/.07)),feet['l'][1])
 for side in ['l','r']:
  pole=interpolate(keys[side],t)['p'];capture(pose,solve_limb(rig,'thigh_'+side,'calf_'+side,'foot_'+side,feet[side][0],pole,feet[side][1],history=history,transport_twist=True))
 contact=smooth((t-.12)/.10)*(1-smooth((t-.30)/.04));rotation=old_q.slerp(flat,contact);plane_target=Vector((.33,-.07,.770))-rotation@palm_offset;target=(old_hand+Vector((0,-forward,lift))).lerp(plane_target,contact);pole=Vector((.50,-.05,rig.pose.bones['pelvis'].head.z+.16));capture(pose,solve_limb(rig,'upperarm_l','lowerarm_l','hand_l',target,pole,rotation,history={},transport_twist=True))
 if contact>.05:
  for name in pose:
   if name.endswith('_l')and name.startswith(('index_','middle_','ring_','pinky_','thumb_')):
    bone=rig.pose.bones[name];bone.rotation_quaternion=Quaternion(original[name]['q']).slerp(Quaternion((1,0,0,0)),contact);capture(pose,[bone])
  bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());heights=[ev.data.vertices[i].co.z for i in palm_ids if abs(ev.data.vertices[i].co.x)<.55 and abs(ev.data.vertices[i].co.y)<.225]
  if heights:
   delta=.753-min(heights)
   if delta>0 or contact>.98:
    target.z+=delta;capture(pose,solve_limb(rig,'upperarm_l','lowerarm_l','hand_l',target,pole,rotation,history={},transport_twist=True))
  for finger,ids in digits.items():
   for attempt in range(20):
    bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());heights=[ev.data.vertices[i].co.z for i in ids if abs(ev.data.vertices[i].co.x)<.55 and abs(ev.data.vertices[i].co.y)<.225]
    if not heights or min(heights)>=.753:break
    for segment in ['01','02','03']:
     bone=rig.pose.bones.get(finger+'_'+segment+'_l')
     if bone is None:continue
     axis=(bone.tail-bone.head).normalized().cross(Vector((0,0,1)))
     if axis.length<.001:continue
     bone.matrix=Matrix.LocRotScale(bone.head.copy(),Quaternion(axis.normalized(),math.radians(1.2))@bone.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[bone])
 new.append(pose)
 if frame%40==0:print('CONTACT_VAULT_POSE',frame,flush=True)
clip['frames']=new;clip['contacts']['support_interval']=[.22,.30];clip['provenance']='Authored obstacle-aware vault with planted palm and lifted leg clearance';(R/'assets/contact-vault-motion.json').write_text(json.dumps(clip,separators=(',',':')));print('CONTACT_VAULT_MOTION_READY',flush=True)
