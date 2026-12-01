import bpy,sys,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,height,scene,cam=prepare_actor()
lengths={b.name:b.length for b in rig.data.bones};worst=0;spans=[];lifts=[]
for pose in clips[0]['frames']:
 apply_pose(rig,pose);bpy.context.view_layer.update()
 for name in ['thigh_l','thigh_r','calf_l','calf_r']:
  b=rig.pose.bones[name];worst=max(worst,abs((b.tail-b.head).length-lengths[name]))
 spans.append(abs(rig.pose.bones['foot_l'].head.y-rig.pose.bones['foot_r'].head.y));lifts.append(max(rig.pose.bones['foot_l'].head.z,rig.pose.bones['foot_r'].head.z))
 low=min(v.co.z for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices);assert abs(low-.003)<.0005,low
assert worst<.0001,worst
print('STRIDE_WARP_PASS','bone_length_error',worst,'max_fore_aft_ankle_separation',max(spans),'max_ankle_height',max(lifts),flush=True)
