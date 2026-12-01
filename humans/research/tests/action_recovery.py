import bpy,sys,math
from pathlib import Path
from mathutils import Quaternion
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,height,scene,cam=prepare_actor();stand=next(c for c in clips if c['label']=='Standing')['frames'][0]
for label in ['Chair','Jump']:
 clip=next(c for c in clips if c['label']==label);pose=clip['frames'][-1]
 for side in ['l','r']:
  angle=math.degrees(Quaternion(stand['clavicle_'+side]['q']).rotation_difference(Quaternion(pose['clavicle_'+side]['q'])).angle)
  print('END_CLAVICLE_ERROR_DEG',label,side,angle,flush=True);assert angle<5,'Unnatural shrug remains at rest'
  angle=math.degrees(Quaternion(stand['foot_'+side]['q']).rotation_difference(Quaternion(pose['foot_'+side]['q'])).angle)
  assert angle<8,'Action ends with a twisted foot'
 assert not clip.get('folded',False),'Action must not force garment choice'
print('ACTION_RECOVERY_PASS',flush=True)
