"""A floor sit needs gluteal support, not merely one lowest body vertex."""
import bpy,sys,json
from pathlib import Path
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor()
standing=next(c for c in clips if c['label']=='Standing')['frames'][0]
apply_pose(rig,standing);bpy.context.view_layer.update()
neutral=[v.co.copy()for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices]
seat=[i for i,p in enumerate(neutral)if .77<p.z<.96 and abs(p.x)<.18 and p.y>.025]
assert seat,'No gluteal support vertices selected'
pose=json.loads((R/'assets/seated-capture/pose-folded.json').read_text())['pose'];apply_pose(rig,pose);bpy.context.view_layer.update()
ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());low=sorted((v.co.z,v.index)for v in ev.data.vertices);seat_low=sorted((ev.data.vertices[i].co.z,i)for i in seat)
print('BODY_LOWEST',[(round(z,5),i,[(body.vertex_groups[g.group].name,round(g.weight,2))for g in ev.data.vertices[i].groups if g.weight>.3])for z,i in low[:3]],flush=True)
print('SEAT_SUPPORT',len(seat),'lowest',seat_low[:8],flush=True)
print('SEAT_BONES',{n:list(rig.pose.bones[n].head)for n in ['pelvis','thigh_l','thigh_r','calf_l','calf_r','foot_l','foot_r']},flush=True)
assert seat_low[0][0]<=.015,'Seated pelvis/gluteal region is floating above the mat'
assert sum(z<=.018 for z,i in seat_low)>=8,'No broad seated support patch'
print('SEATED_SUPPORT_CONTACT_PASS',flush=True)
