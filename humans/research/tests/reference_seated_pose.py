"""Reference failures: toes tuck back under opposite shin; wrists rest near knees."""
import bpy,sys
from pathlib import Path
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor();clip=next(c for c in clips if c['label']=='Floor');apply_pose(rig,clip['frames'][round(.85*(len(clip['frames'])-1))]);bpy.context.view_layer.update()
for side in ['l','r']:
 foot=rig.pose.bones['foot_'+side].head;toe=rig.pose.bones['ball_'+side].head;knee=rig.pose.bones['calf_'+side].head;wrist=rig.pose.bones['hand_'+side].head
 print('SEATED_REFERENCE',side,'foot',list(foot),'toe',list(toe),'knee',list(knee),'wrist',list(wrist),flush=True)
 assert toe.y>foot.y+.025,'Toes project forward instead of tucking back under opposite leg'
 assert abs(wrist.x-knee.x)<.065 and abs(wrist.y-knee.y)<.09 and .07<wrist.z-knee.z<.145,'Hands hover instead of resting over knees'
print('REFERENCE_SEATED_POSE_PASS',flush=True)
