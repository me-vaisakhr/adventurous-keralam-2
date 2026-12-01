"""Finish toe clearance and keep the balancing hand below the face."""
import bpy,sys,json
from pathlib import Path
from mathutils import Vector,Matrix,Quaternion
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from motion_ik import solve_limb,capture
from contact_activities import interpolate,smooth
rig,body,shirt,clips,h,s,c=prepare_actor();path=R/'assets/contact-vault-motion.json';clip=json.loads((R/'source/vault-near-edge-finish-input.json').read_text());keys=[(.37,{'p':Vector((.12,.48,.50))}),(.40,{'p':Vector((.12,.48,.90))}),(.43,{'p':Vector((.12,.25,.90))}),(.53,{'p':Vector((.10,-.50,.86))})]
apply_pose(rig,clip['frames'][0]);bpy.context.view_layer.update();neutral_direction=(rig.pose.bones['hand_l'].head-rig.pose.bones['lowerarm_l'].head).normalized();neutral_rotation=rig.pose.bones['hand_l'].matrix.to_quaternion();neutral_fingers={n:v['q']for n,v in clip['frames'][0].items()if n.endswith('_l')and n.startswith(('thumb_','index_','middle_','ring_','pinky_'))};support_pose=clip['frames'][round(.4*(len(clip['frames'])-1))];apply_pose(rig,support_pose);bpy.context.view_layer.update();support_hand=rig.pose.bones['hand_l'].head.copy();support_rotation=rig.pose.bones['hand_l'].matrix.to_quaternion()
for i,pose in enumerate(clip['frames']):
 t=i/(len(clip['frames'])-1);apply_pose(rig,pose);bpy.context.view_layer.update()
 if .37<t<.53:
  end=rig.pose.bones['foot_l'];q=end.matrix.to_quaternion();pole=rig.pose.bones['calf_l'].head.copy();capture(pose,solve_limb(rig,'thigh_l','calf_l','foot_l',interpolate(keys,t)['p'],pole,q,history=None,transport_twist=True))
 weight=smooth((t-.14)/.06)*(1-smooth((t-.70)/.18))
 if weight>0:
  hand=rig.pose.bones['hand_r'];elbow=rig.pose.bones['lowerarm_r'];old=(hand.head-elbow.head).normalized();q=hand.matrix.to_quaternion();target=hand.head-Vector((0,0,.06*weight));pole=elbow.head.copy();capture(pose,solve_limb(rig,'upperarm_r','lowerarm_r','hand_r',target,pole,q,history=None,transport_twist=True));new=(rig.pose.bones['hand_r'].head-rig.pose.bones['lowerarm_r'].head).normalized();bone=rig.pose.bones['hand_r'];bone.matrix=Matrix.LocRotScale(bone.head.copy(),old.rotation_difference(new)@q,Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[bone])
 if t>.40:
  u=smooth((t-.40)/.16);hand=rig.pose.bones['hand_l'];shoulder=rig.pose.bones['upperarm_l'].head;target=support_hand.lerp(hand.head,u);reach=target-shoulder;limit=.488-.043*u
  if reach.length>limit:target=shoulder+reach.normalized()*limit
  pole=shoulder+Vector((.30,.08,-.17));capture(pose,solve_limb(rig,'upperarm_l','lowerarm_l','hand_l',target,pole,hand.matrix.to_quaternion(),history=None,transport_twist=True));direction=(rig.pose.bones['hand_l'].head-rig.pose.bones['lowerarm_l'].head).normalized();natural=neutral_direction.rotation_difference(direction)@neutral_rotation;q=support_rotation.slerp(natural,u);bone=rig.pose.bones['hand_l'];bone.matrix=Matrix.LocRotScale(bone.head.copy(),q,Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[bone])
  for name,rotation in neutral_fingers.items():
   bone=rig.pose.bones[name];bone.rotation_quaternion=Quaternion(support_pose[name]['q']).slerp(Quaternion(rotation),u);capture(pose,[bone])
clip['provenance']+='; toes lift before advancing and lower free-hand balance';path.write_text(json.dumps(clip,separators=(',',':')));print('NEAR_EDGE_VAULT_FINISHED',flush=True)
