"""Reject the previous backward knee pickup and hand raised behind the head."""
import bpy,sys,json
from pathlib import Path
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,s,c=prepare_actor();clip=json.loads((R/'assets/contact-vault-motion.json').read_text());failures=[]
for i,pose in enumerate(clip['frames']):
 t=i/(len(clip['frames'])-1)
 if not .34<t<.57:continue
 apply_pose(rig,pose);bpy.context.view_layer.update();pelvis=rig.pose.bones['pelvis'].head;knee=rig.pose.bones['calf_l'].head;wrist=rig.pose.bones['hand_r'].head;head=rig.pose.bones['head'].head
 if knee.y>pelvis.y+.05:failures.append((i,'knee behind hips',knee.y-pelvis.y))
 if wrist.z>head.z-.06:failures.append((i,'free hand near head',head.z-wrist.z))
print('VAULT_REFERENCE_MOTION_FAILURES',len(failures),failures[:8],flush=True);assert not failures,'Vault does not match the intended forward step-through';print('VAULT_KNEE_AND_FREE_ARM_PASS',flush=True)
