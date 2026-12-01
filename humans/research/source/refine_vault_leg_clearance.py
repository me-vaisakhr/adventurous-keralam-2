"""Heel pickup before threading the free leg over the tabletop.
The planted right foot and torso/palm paths stay fixed. The free heel folds
back during pickup, instead of driving a nearly straight thigh into the board.
"""
import bpy,sys,json,math
from pathlib import Path
from mathutils import Vector
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from motion_ik import solve_limb,capture
from contact_activities import interpolate,smooth
rig,body,shirt,clips,h,s,c=prepare_actor();path=R/'assets/contact-vault-motion.json';clip=json.loads((R/'source/vault-heel-input.json').read_text());keys=[(.31,{'p':Vector((.12,.47,.073))}),(.35,{'p':Vector((.12,.75,.50))}),(.39,{'p':Vector((.12,.60,.86))}),(.53,{'p':Vector((.10,-.40,.86))})];history={'__rate':math.radians(4)}
for frame,pose in enumerate(clip['frames']):
 t=frame/(len(clip['frames'])-1);apply_pose(rig,pose);bpy.context.view_layer.update();foot=rig.pose.bones['foot_l'];target=interpolate(keys,t)['p']if .31<t<.53 else foot.head.copy();q=foot.matrix.to_quaternion()
 if .31<t<.35:target.y+=.06*math.sin(math.pi*(t-.31)/.04)**2
 weight=smooth((t-.30)/.04)*(1-smooth((t-.53)/.08));pole=rig.pose.bones['calf_l'].head.lerp(Vector((.22,target.y-.45,rig.pose.bones['pelvis'].head.z+.20)),weight);capture(pose,solve_limb(rig,'thigh_l','calf_l','foot_l',target,pole,q,history=history))
clip['provenance']+='; free heel pickup before forward threading';path.write_text(json.dumps(clip,separators=(',',':')));(R/'source/vault-before-dressing.json').write_text(json.dumps(clip,separators=(',',':')));print('VAULT_HEEL_PICKUP_READY',flush=True)
