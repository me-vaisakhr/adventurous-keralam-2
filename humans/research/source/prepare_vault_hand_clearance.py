"""Begin the vault with fingers outside the dressed wrap.
Only the free-hand preparation is changed; the planted palm and feet retain
all their support contacts. Wrist orientation follows the changed forearm.
"""
import bpy,sys,json,math
from pathlib import Path
from mathutils import Vector,Matrix
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from motion_ik import solve_limb,capture
from contact_activities import smooth
rig,body,shirt,clips,h,s,c=prepare_actor();path=R/'assets/contact-vault-motion.json';clip=json.loads((R/'source/vault-before-dressing.json').read_text())
for i,pose in enumerate(clip['frames']):
 t=i/(len(clip['frames'])-1)
 if t>.14:break
 apply_pose(rig,pose);bpy.context.view_layer.update()
 for side,sign in [('l',1),('r',-1)]:
  hand=rig.pose.bones['hand_'+side];elbow=rig.pose.bones['lowerarm_'+side];old=(hand.head-elbow.head).normalized();q=hand.matrix.to_quaternion();target=hand.head+Vector((sign*.08*(1-smooth(t/.14)),0,0));pole=elbow.head+Vector((sign*.02,0,0));capture(pose,solve_limb(rig,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,target,pole,q,history={},transport_twist=True));direction=(rig.pose.bones['hand_'+side].head-rig.pose.bones['lowerarm_'+side].head).normalized();bone=rig.pose.bones['hand_'+side];bone.matrix=Matrix.LocRotScale(bone.head.copy(),old.rotation_difference(direction)@bone.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[bone])
clip['provenance']+='; fingers start outside the wrap';path.write_text(json.dumps(clip,separators=(',',':')));(R/'source/vault-near-edge-finish-input.json').write_text(json.dumps(clip,separators=(',',':')));print('VAULT_DRESSED_HAND_PREPARATION_READY',flush=True)
