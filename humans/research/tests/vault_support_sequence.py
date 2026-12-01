"""A safety vault steps from the ground onto the opposite supporting foot."""
import bpy,sys,json
from pathlib import Path
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor();clip=json.loads((R/'assets/contact-vault-motion.json').read_text());groups={s:{g.index for g in body.vertex_groups if g.name in ['foot_'+s,'ball_'+s]}for s in ['l','r']};ids={s:[v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in groups[s])>.5]for s in groups};failures=[]
for frame,pose in enumerate(clip['frames']):
 t=frame/(len(clip['frames'])-1)
 if not(.14<t<.31 or .30<t<.63):continue
 apply_pose(rig,pose);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get())
 if .14<t<.31:
  low=min(ev.data.vertices[i].co.z for i in ids['l'])
  if abs(low-.003)>.012:failures.append((frame,'grounded left sole',low))
 if .30<t<.63:
  points=[ev.data.vertices[i].co for i in ids['r']if abs(ev.data.vertices[i].co.x)<.55 and abs(ev.data.vertices[i].co.y)<.225]
  low=min((p.z for p in points),default=99)
  if abs(low-.753)>.012:failures.append((frame,'supporting right sole',low))
print('VAULT_SUPPORT_FAILURES',len(failures),failures[:8],flush=True);assert not failures,'Safety vault loses its prescribed foot support';print('VAULT_SUPPORT_SEQUENCE_PASS',flush=True)
