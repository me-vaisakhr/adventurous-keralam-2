"""Garment collision cannot be solved if its wearer intersects the obstacle."""
import bpy,sys,json
from pathlib import Path
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor();clip=next(c for c in clips if c['label']=='Vault')
if '--candidate'in sys.argv:clip=json.loads((R/'assets/contact-vault-motion.json').read_text())
worst=[];margins=[];palm_support=[]
leg_groups={g.index for g in body.vertex_groups if g.name.startswith(('pelvis','thigh_','calf_'))};protected={v.index for v in body.data.vertices if .18<v.co.z<1.04 and sum(g.weight for g in v.groups if g.group in leg_groups)>.5};palm_group=body.vertex_groups['hand_l'].index;palm_ids=[v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group==palm_group)>.75]
for frame,pose in enumerate(clip['frames']):
 apply_pose(rig,pose);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());hits=[]
 for v in ev.data.vertices:
  p=v.co;depth=min(.55-abs(p.x),.225-abs(p.y),p.z-.706,.750-p.z)
  if depth>.003:hits.append((depth,v.index,list(p)))
 if '--candidate'in sys.argv:
  near=[]
  for i in protected:
   p=ev.data.vertices[i].co;dx=max(0,abs(p.x)-.55);dy=max(0,abs(p.y)-.225);dz=max(0,.706-p.z,p.z-.75)
   if (dx*dx+dy*dy+dz*dz)**.5<.012:near.append(i)
  if near:margins.append((frame,len(near)))
  if clip['contacts']['support_interval'][0]+.01<frame/(len(clip['frames'])-1)<clip['contacts']['support_interval'][1]-.01:
   heights=[ev.data.vertices[i].co.z-.75 for i in palm_ids if abs(ev.data.vertices[i].co.x)<.55 and abs(ev.data.vertices[i].co.y)<.225]
   if heights:palm_support.append((frame,min(heights)))
 if hits:
  depth,index,p=max(hits);groups=[(body.vertex_groups[g.group].name,round(g.weight,2))for g in ev.data.vertices[index].groups if g.weight>.3];worst.append((depth,frame,len(hits),p,groups))
print('BODY_TABLE_INTRUSION',len(worst),'frames','examples',sorted(worst,reverse=True)[:8],flush=True)
if '--candidate'in sys.argv:
 print('CLOTH_OBSTACLE_MARGIN_FAILURES',margins[:12],len(margins),flush=True);print('PLANTED_PALM_CLEARANCE',palm_support,flush=True)
 assert not margins,'Clothed limbs need space between skin and table'
 assert palm_support and max(abs(x[1])for x in palm_support)<.012,'Planted palm is floating above the table'
assert not worst,'Body animation intersects the table; cloth cannot maintain clearance'
print('VAULT_OBSTACLE_CLEARANCE_PASS',flush=True)
