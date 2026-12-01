"""Front madakku over the shirt hem, using the verified inner cloth as a cage.

This is an authored, constrained drape corrective, not a fresh free-cloth bake.
The lower simulated cloth stays unchanged; the hidden upper fastening band
is fitted beneath the shirt, while the outer panel follows the moving surface. The returned hem gathers at the front outside the shirt.
"""
import bpy,sys,json,array,math,bisect
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from shirt_front_tuck import tuck_shirt_front
from actor_finish import lower_garment_collider
rig,body,shirt,clips,height,scene,cam=prepare_actor();collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,height)
info=next(c for c in json.loads((ROOT/'assets/cloth-clips.json').read_text())if c['label']=='Jog')
values=array.array('f');values.frombytes((ROOT/'source/fold-base-verified.bin').read_bytes());original=array.array('f',values)
cols=info['cols'];rows=info['rows'];inner=info['inner_columns'];count=cols*rows;stride=count*3
tuck_shirt_front(shirt)
clip=next(c for c in clips if c['label']=='Jog');worst_contact=0;worst_under=0;shirt_checks=0;edge_errors=[]
def position(frame,vertex):
 i=frame*stride+vertex*3;return Vector((original[i],-original[i+2],original[i+1]))
def inside(tree,p):
 d=Vector((1,.173,.071)).normalized();origin=p+d*.00001;hits=0
 for _ in range(32):
  hit,_,_,_=tree.ray_cast(origin,d,5)
  if hit is None:break
  hits+=1;origin=hit+d*.0001
 return hits%2==1
for frame in range(info['frames']):
 apply_pose(rig,clip['frames'][frame]);bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get()
 ev=collider.evaluated_get(deps);body_tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons])
 ev=shirt.evaluated_get(deps);shirt_tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons])
 center=rig.pose.bones['pelvis'].head.copy();rotation=rig.pose.bones['pelvis'].matrix.to_quaternion()@rig.data.bones['pelvis'].matrix_local.to_quaternion().inverted();forward=rotation@Vector((0,-1,0));yaw=math.atan2(forward.x,-forward.y)
 if frame==0:print('WAIST_HEIGHTS','pelvis',center.z,'original_top',position(frame,cols+60).z,flush=True)
 for row in range(rows):
  t=row/(rows-1);returned=max(0,2*t-1);gather=max(0,min(1,(returned-.35)/.65));gather=gather*gather*(3-2*gather)
  ring=[]
  for col in range(inner):
   p=position(frame,row*cols+col);d=p-center;angle=math.atan2(d.x,-d.y)%math.tau
   ring.append((angle,math.hypot(d.x,d.y),p.z))
  ring.sort();angles=[item[0]for item in ring]
  for col in range(inner,cols):
   u=(col-inner)/(cols-inner-1);local_angle=(-1.5+1.54*u)*(1-.65*gather)
   angle=(local_angle+yaw)%math.tau;k=bisect.bisect_right(angles,angle);a=ring[(k-1)%inner];b=ring[k%inner]
   aa=a[0];bb=b[0]
   if bb<=aa:bb+=math.tau
   target=angle if angle>=aa else angle+math.tau;f=(target-aa)/(bb-aa)
   radius=a[1]*(1-f)+b[1]*f+.007;z=a[2]*(1-f)+b[2]*f+.002
   if row>=rows-9:
    amount=(row-(rows-9))/8;amount=amount*amount*(3-2*amount)
    crest=center.z+height*.028+.014*math.sin(math.pi*amount)-.008*amount-.008*(2*u-1)**2
    z=z*(1-amount)+crest*amount
    radius+=.004*math.sin(math.pi*amount)
   if row==rows-1:radius+=.003
   direction=Vector((math.sin(angle),-math.cos(angle),0));origin=Vector((center.x,center.y,z))
   # Fit to the outer radial body envelope, not a concave interpolated
   # cloth ring that can cut across a swinging thigh.
   hit,_,_,_=body_tree.ray_cast(origin+direction*.6,-direction,1.2)
   if hit is not None:radius=max(radius,(hit-origin).dot(direction)+.004)
   # Only the raised return goes over the shirt. The original top tuck stays underneath.
   if row>rows//2:
    # Keep the entire raised return outside the shirt, not just its top
    # vertex row. The old fading clearance reached zero at the hem and
    # connected inside/outside vertices through the shirt surface.
    probe_z=max(z,center.z+height*.030)
    probe=Vector((center.x,center.y,probe_z))
    hit,normal,_,distance=shirt_tree.ray_cast(probe,direction,.45)
    if hit is not None and normal.dot(direction)>.1:
     radius=max(radius,distance+.012)
     if row>=rows-9:shirt_checks+=1;assert radius-distance>=.0119
   p=origin+direction*radius
   near,normal,_,_=body_tree.find_nearest(p)
   if (p-near).dot(normal)<-.0005 and inside(body_tree,p):
    q=near+normal*.002
    if inside(body_tree,q):q=near-normal*.002
    assert not inside(body_tree,q),(frame,row,col,'No safe body exit')
    worst_contact=max(worst_contact,(p-q).length);p=q
   i=frame*stride+(row*cols+col)*3;values[i:i+3]=array.array('f',(p.x,p.z,-p.y))
   if col==cols-1:edge_errors.append(abs(math.atan2(p.x-center.x,-(p.y-center.y))-yaw))
# Keep the unraised waist and inner return beneath the shirt. The old
 # waist guide sampled a different height and left the hem-crossing rows out.
 for row in range(rows):
  for col in range(cols):
   if col>=inner and row>rows//2:continue
   i=frame*stride+(row*cols+col)*3;p=Vector((values[i],-values[i+2],values[i+1]))
   if not(row<=5 or row>=rows-6):continue
   d=p-Vector((center.x,center.y,p.z));radius=d.length
   if radius<.001:continue
   direction=d.normalized();probe=Vector((center.x,center.y,max(p.z,center.z+height*.030)))
   hit,normal,_,distance=shirt_tree.ray_cast(probe,direction,.45)
   if hit is None or normal.dot(direction)<.1:continue
   allowed=distance-.009
   if radius>allowed or row<=5 or row>=rows-6:
    origin=Vector((center.x,center.y,p.z));body_hit,_,_,_=body_tree.ray_cast(origin+direction*.6,-direction,1.2)
    body_radius=(body_hit-origin).dot(direction)+.003 if body_hit is not None else 0
    # The original fastening is a snug body-following band under
    # the shirt. Following the loose shirt's concave wrinkles instead
    # caused hidden band edges to enter and leave its surface.
    target=body_radius if body_hit is not None else allowed
    if target<radius:
     q=origin+direction*target
     # Shirt fitting uses the same 8 cm cap as the folded waist
     # guide in condition_cloth.py; body penetration remains capped at 3 cm.
     worst_under=max(worst_under,(q-p).length)
     assert (q-p).length<.08,('Underlying shirt fit exceeded bound',frame,row,col,(q-p).length)
     values[i:i+3]=array.array('f',(q.x,q.z,-q.y))
values[-stride:]=values[:stride]
assert worst_contact<.03,('Contact corrective exceeded bound',worst_contact)
assert max(edge_errors)<.12,('Free edge is not at front centre',max(edge_errors))
assert shirt_checks>=info['frames']-2,('Returned hem not checked against shirt',shirt_checks)
# The lower verified cage is retained exactly; only the hem-crossing upper band is adjusted.
for frame in range(info['frames']-1):
 for row in range(rows):
  start=frame*stride+row*cols*3
  for col in range(inner):
   i=start+col*3
   if original[i+1]<.65:assert values[i:i+3]==original[i:i+3]
(ROOT/'assets/jog-cloth.bin').write_bytes(values.tobytes())
metadata=json.loads((ROOT/'assets/cloth-clips.json').read_text());item=next(c for c in metadata if c['label']=='Jog');item.update(construction='front-centred-fold-corrective',drape_revision='06: raised hem overlaps front and hip shirt hem',maximum_front_fold_contact_cleanup=worst_contact,front_edge_max_angle_radians=max(edge_errors),shirt_return_clearance_checks=shirt_checks,maximum_under_shirt_fit=worst_under)
(ROOT/'assets/cloth-clips.json').write_text(json.dumps(metadata,indent=2))
print('FRONT_FOLD_PASS','max_contact_m',worst_contact,'max_edge_angle',max(edge_errors),'shirt_clearance_frames',shirt_checks,'under_shirt_fit_m',worst_under,flush=True)
