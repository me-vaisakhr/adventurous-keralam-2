"""Keep free fingertips above the tabletop during the approach.
Leaves the verified pelvis/leg trajectories and planted palm unchanged.
"""
import bpy,sys,json,math
from pathlib import Path
from mathutils import Vector
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from motion_ik import solve_limb,capture
rig,body,shirt,clips,h,scene,cam=prepare_actor();p=R/'assets/contact-vault-motion.json';clip=json.loads(p.read_text());ids=[v.index for v in body.data.vertices if any(body.vertex_groups[g.group].name.endswith('_r')and body.vertex_groups[g.group].name.startswith(('hand_','thumb_','index_','middle_','ring_','pinky_'))and g.weight>.35 for g in v.groups)];count=0
for i,pose in enumerate(clip['frames']):
 if not .08<i/(len(clip['frames'])-1)<.23:continue
 apply_pose(rig,pose);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());near=[ev.data.vertices[k].co.z for k in ids if abs(ev.data.vertices[k].co.x)<.55 and abs(ev.data.vertices[k].co.y)<.225]
 if not near or min(near)>.76:continue
 phase=i/(len(clip['frames'])-1);blend=math.sin(math.pi*(phase-.08)/.15)**2;hand=rig.pose.bones['hand_r'];target=hand.head+Vector((0,0,.065*blend));pole=rig.pose.bones['upperarm_r'].head+Vector((-.30,.05,-.15));capture(pose,solve_limb(rig,'upperarm_r','lowerarm_r','hand_r',target,pole,hand.matrix.to_quaternion(),history={},transport_twist=True));count+=1
clip['provenance']+='; free-hand lift before forward travel';p.write_text(json.dumps(clip,separators=(',',':')));(R/'source/vault-heel-input.json').write_text(json.dumps(clip,separators=(',',':')));(R/'source/vault-before-dressing.json').write_text(json.dumps(clip,separators=(',',':')));print('FREE_HAND_CLEARANCE_READY',count,flush=True)
