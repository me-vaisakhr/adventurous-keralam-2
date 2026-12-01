import bpy,sys,math
from pathlib import Path
from mathutils import Vector,Quaternion
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,height,scene,cam=prepare_actor()
walk=next(c for c in clips if c['label']=='Walk');heads=[];hands=[]
for pose in walk['frames'][:-1]:
 apply_pose(rig,pose);bpy.context.view_layer.update();heads.append(rig.pose.bones['head'].matrix.to_quaternion());hands.append([rig.pose.bones['hand_'+s].head.copy()for s in ['l','r']])
vel=[]
for i,q in enumerate(heads):
 delta=q.rotation_difference(heads[(i+1)%len(heads)]);delta.normalize()
 if delta.w<0:delta.negate()
 vel.append(Vector(delta.axis)*delta.angle)
acc=max((v-vel[i-1]).length for i,v in enumerate(vel));print('WALK_HEAD_ANGULAR_ACCEL_DEG',math.degrees(acc),flush=True)
assert math.degrees(acc)<.55,'Walking head jerks at the loop seam'
for side in (0,1):assert max(p[side].y for p in hands)-min(p[side].y for p in hands)>.08,'Arm swing lost'
assert {'Chair','Floor','Jump','Vault'}<=set(c['label']for c in clips),'Missing requested actions'
print('MOTION_EXPANSION_PASS',flush=True)
