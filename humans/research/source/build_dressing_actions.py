"""Reference-led fixed-body dressing choreography with material-space grips.

The cloth is an authored guide cache with local body contact fitting, not an
unrestricted cloth simulation. Never overwrite the accepted locomotion drapes.
"""
import bpy,bmesh,sys,json,copy,array,math,argparse,hashlib
from pathlib import Path
from mathutils import Vector,Quaternion,Matrix
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose,frame_axes
from motion_ik import solve_limb,capture
from surface_clearance import clear_surfaces
from body_chart import smooth_body_chart
from dressing_geometry import COLS,ROWS,DURATIONS,PHASES,sheet,sample,smooth,state
from dressing_assets import shirt_access,shorts_underlayer,tuck_amount
parser=argparse.ArgumentParser();parser.add_argument('--output',default='dressing');parser.add_argument('--clip',choices=['Wear','Fold','Unfold']);parser.add_argument('--start-frame',type=int,default=0);parser.add_argument('--no-manifest',action='store_true');parser.add_argument('--end-frame',type=int);args=parser.parse_args(sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else [])
rig,body,shirt,clips,height,scene,cam=prepare_actor();shirt_key=shirt_access(shirt);shorts=shorts_underlayer(body,rig);standing=json.loads((R/'assets/standing-gestures.json').read_text())['Relaxed']['pose'];finger_path=json.loads((R/'assets/crossed-transition.json').read_text())['frames'];apply_pose(rig,standing);bpy.context.view_layer.update();feet={s:rig.pose.bones['foot_'+s].head.copy()for s in ['l','r']};feetq={s:rig.pose.bones['foot_'+s].matrix.to_quaternion()for s in ['l','r']};knees={s:rig.pose.bones['calf_'+s].head.copy()for s in ['l','r']};relaxed={s:rig.pose.bones['middle_02_'+s].head.copy()for s in ['l','r']};relaxed_elbows={s:rig.pose.bones['lowerarm_'+s].head.copy()for s in ['l','r']};relaxedq={s:rig.pose.bones['hand_'+s].matrix.to_quaternion()for s in ['l','r']};align={}
for side,sign in [('l',1),('r',-1)]:relaxed[side].x+=sign*.035
for side in ['l','r']:
 hand=rig.pose.bones['hand_'+side];d=rig.pose.bones['middle_01_'+side].head-hand.head;w=rig.pose.bones['index_01_'+side].head-rig.pose.bones['pinky_01_'+side].head;n=d.cross(w)*(-1 if side=='l'else 1);align[side]=frame_axes(d,n).inverted()@hand.matrix.to_quaternion()
raw=array.array('f');profile=json.loads((R/'assets/gesture-standing/Standing-long.json').read_text());raw.frombytes((R/'assets'/profile['file']).read_bytes());base=[Vector((raw[i],-raw[i+2],raw[i+1]))for i in range(0,COLS*ROWS*3,3)];# A clean material parameterization is essential for folding: the old free
# cloth cache has row-dependent angular drift and overlapping lap radii.
# Retain its draped radial envelope, but use a periodic ring and one ordered sheet.
import bisect
source_base=[p.copy()for p in base];tables=[];BINS=192
for row in range(ROWS):
 samples=sorted((math.atan2(p.x-.012,-(p.y+.012))%math.tau,math.hypot(p.x-.012,p.y+.012))for p in source_base[row*COLS:(row+1)*COLS]);angles=[p[0]for p in samples];ring=[]
 for j in range(BINS):
  angle=j*math.tau/BINS;k=bisect.bisect_right(angles,angle);a=samples[(k-1)%COLS];b=samples[k%COLS];aa=a[0];bb=b[0]
  if bb<=aa:bb+=math.tau
  if angle<aa:angle+=math.tau
  ring.append(a[1]+(b[1]-a[1])*(angle-aa)/max(.00001,bb-aa))
 tables.append([sum(ring[(j+k)%BINS]for k in [-2,-1,0,1,2])/5 for j in range(BINS)])
waist0=sum(p.z for p in source_base[:COLS])/COLS;hem0=sum(p.z for p in source_base[-COLS:])/COLS
for row in range(ROWS):
 for col in range(COLS):
  u=col/(COLS-1);v=row/(ROWS-1);angle=-1.5+(math.tau+1.5)*u;position=(angle%math.tau)*BINS/math.tau;j=int(position);radius=tables[row][j%BINS]*(1-(position-j))+tables[row][(j+1)%BINS]*(position-j);radius+=.006*u
  base[row*COLS+col]=Vector((.012+radius*math.sin(angle),-.012-radius*math.cos(angle),waist0+(hem0-waist0)*v))
waist=sum(p.z for p in base[:COLS])/COLS;hem=sum(p.z for p in base[-COLS:])/COLS;depth=waist-hem;center=Vector((.012,-.012,0));folder=R/'assets'/args.output;folder.mkdir(exist_ok=True)
# Actual lower-body surface only; hands are explicit local contacts, not a radial cage.
armgroups={g.index for g in body.vertex_groups if g.name.startswith(('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_'))}
allowed={v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in armgroups)<.25 and v.co.z<1.17};body_faces=[list(p.vertices)for p in body.data.polygons if all(i in allowed for i in p.vertices)]
hand_ids={};hand_faces={};vertex_weights={};inv_rest={b.name:b.matrix_local.inverted()for b in rig.data.bones}
for side in ['l','r']:
 groups={g.index for g in body.vertex_groups if g.name.endswith('_'+side)and g.name.startswith(('hand_','index_','middle_','ring_','pinky_','thumb_'))};ids=[v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in groups)>.5];lookup={v:i for i,v in enumerate(ids)};hand_ids[side]=ids;hand_faces[side]=[[lookup[i]for i in p.vertices]for p in body.data.polygons if all(i in lookup for i in p.vertices)]
 for i in ids:vertex_weights[i]=[(body.vertex_groups[g.group].name,g.weight)for g in body.data.vertices[i].groups if body.vertex_groups[g.group].name in inv_rest]
def hand_surface(side):
 matrices={name:rig.pose.bones[name].matrix@inv_rest[name]for i in hand_ids[side]for name,w in vertex_weights[i]};points=[]
 for i in hand_ids[side]:
  p=Vector();total=0
  for name,w in vertex_weights[i]:p+=(matrices[name]@body.data.vertices[i].co)*w;total+=w
  points.append(p/max(total,1e-8))
 return BVHTree.FromPolygons(points,hand_faces[side])
def body_tree():
 deps=bpy.context.evaluated_depsgraph_get();ev=body.evaluated_get(deps);points=[v.co.copy()for v in ev.data.vertices];faces=[list(f)for f in body_faces];offset=len(points);ev=shorts.evaluated_get(deps);points.extend(v.co.copy()for v in ev.data.vertices);faces.extend([i+offset for i in p.vertices]for p in ev.data.polygons);return BVHTree.FromPolygons(points,faces)
def body_surfaces():
 deps=bpy.context.evaluated_depsgraph_get();ev=body.evaluated_get(deps);skin=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],body_faces)
 solid=[mod for mod in shorts.modifiers if mod.type=='SOLIDIFY'];states=[mod.show_viewport for mod in solid]
 for mod in solid:mod.show_viewport=False
 bpy.context.view_layer.update();ev=shorts.evaluated_get(bpy.context.evaluated_depsgraph_get());mesh=bmesh.new();mesh.from_mesh(ev.data);bmesh.ops.holes_fill(mesh,edges=[edge for edge in mesh.edges if edge.is_boundary],sides=0);bmesh.ops.recalc_face_normals(mesh,faces=list(mesh.faces));underlayer=BVHTree.FromBMesh(mesh);mesh.free()
 for mod,state in zip(solid,states):mod.show_viewport=state
 bpy.context.view_layer.update();return [skin,underlayer]

def torso_tree():
 ev=shirt.evaluated_get(bpy.context.evaluated_depsgraph_get());v=[p.co.copy()for p in ev.data.vertices];arm={g.index for g in shirt.vertex_groups if g.name.startswith(('upperarm_','lowerarm_','hand_'))};allowed={p.index for p in ev.data.vertices if sum(g.weight for g in p.groups if g.group in arm)<.15 and p.co.z<1.15};faces=[list(p.vertices)for p in ev.data.polygons if all(i in allowed for i in p.vertices)];return BVHTree.FromPolygons(v,faces)
def fit_sheet(points,lower,torso,label,s):
 # The standing fold is already fitted by one shared body field. Independent
 # per-layer projections would collapse its guaranteed material separation.
 if label!='Wear'and s.get('foot_lift',0)<.001 and abs(s.get('weight_shift',0))<.0001:return 0
 maximum=0
 for i,p in enumerate(points):
  row=i//COLS;u=(i%COLS)/(COLS-1);v=row/(ROWS-1);d=Vector((p.x-center.x,p.y-center.y,0));radius=d.length
  if radius<.02:continue
  d/=radius;origin=Vector((center.x,center.y,p.z));hit,_,_,travel=lower.ray_cast(origin+d*.75,-d,1.5)
  target=radius
  tucked=smooth((u-.93)/.07)*smooth((v-.88)/.12)*s.get('tuck_strength',0)
  if s.get('foot_lift',0)>.001 or abs(s.get('weight_shift',0))>.0001:
   # A bent leg is not a radial body envelope. Keep air between shin and torso.
   fixed=clear_surfaces(p,active_surfaces,.006);maximum=max(maximum,(fixed-p).length);p[:]=fixed;d=Vector((p.x-center.x,p.y-center.y,0));radius=d.length;d/=max(radius,.001);target=radius
  elif hit is not None:target=max(target,.75-travel+(.003+.008*s['_layers'][i]+.006*u)*(1-tucked)+.006*tucked)
  if label!='Wear'and tucked<.1 and s['_layers'][i]>.1 and p.z>.885+s['root']-.035:
   # Only raised returning material goes outside the shirt; the old waist remains under it.
   probe=Vector((center.x,center.y,max(p.z,.885+s['root']+.008)));hit,_,_,travel=torso.ray_cast(probe+d*.6,-d,1.2)
   if hit is not None:
    weight=smooth((p.z-(.885+s['root']-.035))/.035);target=max(target,radius+max(0,.6-travel+.004+.008*max(0,s['_layers'][i]-1)+.006*u-radius)*weight)
  delta=target-radius;maximum=max(maximum,delta);p+=d*delta
 return maximum

def finger_pose(pose,side,amount):
 pos=max(0,min(1,amount))*(len(finger_path)-1);a=int(pos);b=min(a+1,len(finger_path)-1)
 for name in pose:
  if name.endswith('_'+side)and name.startswith(('index_','middle_','ring_','pinky_','thumb_')):pose[name]['q']=list(Quaternion(finger_path[a][name]['q']).slerp(Quaternion(finger_path[b][name]['q']),pos-a))

def set_hand(pose,side,goal,amount,held,normal=Vector((0,1,0)),rest_amount=0.0,pole_z=1.18):
 # The contact is a real skin pad, not a wrist joint. Use the validated finger library.
 finger_pose(pose,side,amount);apply_pose(rig,pose);bpy.context.view_layer.update();sign=1 if side=='l'else -1;q=frame_axes(Vector((0,0,-1)),-normal)@align[side]
 hand=rig.pose.bones['hand_'+side];offset=rig.pose.bones['middle_02_'+side].head-hand.head;offset=q@hand.matrix.to_quaternion().inverted()@offset;wrist=goal-offset-normal*.011;pole=Vector((sign*.32,-.12*normal.y,pole_z)).lerp(relaxed_elbows[side],rest_amount);error=0;contact=goal.copy()
 for iteration in range(12):
  capture(pose,solve_limb(rig,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,wrist,pole,q,history={},transport_twist=True));bpy.context.view_layer.update();hand=rig.pose.bones['hand_'+side];direction=(hand.head-rig.pose.bones['lowerarm_'+side].head).normalized();direction=direction.lerp(Vector((0,0,-1)),.25);direction.z=min(direction.z,-.35);direction.normalize();q=(frame_axes(direction,-normal)@align[side]).slerp(relaxedq[side],rest_amount);hand.matrix=Matrix.LocRotScale(hand.head.copy(),q,Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[hand]);surface=hand_surface(side);query=rig.pose.bones['middle_02_'+side].head+normal*.025;hit,n,_,_=surface.find_nearest(query);contact=hit+n*.002;delta=goal-contact;error=delta.length
  if error<.001:break
  wrist+=delta.normalized()*min(delta.length,.025)
 return contact,error


# One common body/underlayer field preserves the nested material chart.
# The raised leg still receives its local nonconvex contact correction later.
static_lower=body_tree();maximum_base_fit=0
for row in range(ROWS):
 for col in range(COLS):
  u=col/(COLS-1);p=base[row*COLS+col];delta=Vector((p.x-center.x,p.y-center.y,0));radius=delta.length;direction=delta.normalized();origin=Vector((center.x,center.y,p.z))+direction*.75;hit,_,_,travel=static_lower.ray_cast(origin,-direction,.75)
  if hit is not None:
   target=max(radius,.75-travel+.003+.006*u);maximum_base_fit=max(maximum_base_fit,target-radius);base[row*COLS+col]+=direction*(target-radius)
base=smooth_body_chart(base,COLS,ROWS,center)
print('DRESSING_SHARED_BODY_FIELD',maximum_base_fit,flush=True)

manifest=[]
for label in ([args.clip]if args.clip else ['Wear','Fold','Unfold']):
 duration=DURATIONS[label];count=round(duration*30)+1;values=array.array('f');poses=[];grips=[];shirt_lifts=[];posture_roots=[];support_radii=[];leg_lifts=[];foot_pins=[];limits={'maximum_radial_fit_m':0,'maximum_grip_error_m':0};previous_contacts={};last_foot_contact=None;foot_material_local=None
 if args.start_frame:
  assert args.clip and 0<args.start_frame<count
  prior=json.loads((folder/f'{label}.json').read_text());motion=json.loads((folder/f'{label}-motion.json').read_text());assert prior['frames']==count
  start=args.start_frame;values.frombytes((R/'assets'/prior['file']).read_bytes()[:start*COLS*ROWS*12]);poses=motion['frames'][:start];grips=prior['grips'][:start];shirt_lifts=prior['shirt_lift'][:start];posture_roots=prior['posture_roots'][:start];support_radii=prior['support_radii'][:start];leg_lifts=prior['leg_lifts'][:start];foot_pins=prior['foot_pins'][:start];limits=prior['limits'].copy()
 stop=min(count,args.end_frame)if args.end_frame is not None else count
 suffix_profile=json.loads((folder/f'{label}.json').read_text())if stop<count else None
 suffix_motion=json.loads((folder/f'{label}-motion.json').read_text())if stop<count else None
 suffix_bytes=(R/'assets'/suffix_profile['file']).read_bytes()[stop*COLS*ROWS*12:]if stop<count else b''
 for frame in range(args.start_frame,stop):
  t=frame/30;points,s=sheet(label,t,base,waist,depth,center);pose=copy.deepcopy(standing);apply_pose(rig,pose);bpy.context.view_layer.update()
  pelvis=rig.pose.bones['pelvis'];m=pelvis.matrix.copy();m.translation.z+=s['root'];m.translation.x+=s.get('weight_shift',0);pelvis.matrix=m;bpy.context.view_layer.update();capture(pose,[pelvis]);spine=rig.pose.bones['spine_01'];spine.matrix=Matrix.LocRotScale(spine.head.copy(),Quaternion((1,0,0),s['lean'])@spine.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[spine])
  neck=rig.pose.bones['neck_01'];neck.matrix=Matrix.LocRotScale(neck.head.copy(),Quaternion((1,0,0),s['lean']*.24)@neck.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[neck])
  for side,sign in [('l',1),('r',-1)]:
   lift=s.get('foot_lift',0)if side=='r'else 0;theta=1.55*lift;rise=(1-math.cos(theta))/(1-math.cos(1.55));target=knees[side]+Quaternion((1,0,0),theta)@(feet[side]-knees[side]);target.x+=s.get('weight_shift',0)*smooth((rise-.03)/.30)
   pitch=theta*smooth((rise-.02)/.25);rotation=Quaternion((1,0,0),pitch)@feetq[side];pole=knees[side]+Vector((s.get('weight_shift',0),0,0))
   capture(pose,solve_limb(rig,'thigh_'+side,'calf_'+side,'foot_'+side,target,pole,rotation,history={},transport_twist=True))
  shirt_key.value=s['shirt_lift'];shirt.data.shape_keys.key_blocks['DressingTuck'].value=tuck_amount(label,t);bpy.context.view_layer.update();lower=body_tree();torso=torso_tree();active_surfaces=body_surfaces()if s.get('foot_lift',0)>.001 or abs(s.get('weight_shift',0))>.0001 else [];fit=fit_sheet(points,lower,torso,label,s);limits['maximum_radial_fit_m']=max(limits['maximum_radial_fit_m'],fit)
  frame_grips=[];frame_foot=[]
  if label=='Fold'and .40<t<1.45:
   u=.64;v=1.;edge=sample(points,u,v)
   if t<=1.05:
    ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());groups={g.index for g in body.vertex_groups if g.name in ['foot_r','ball_r']};ids={v.index for v in body.data.vertices if v.co.z<.20 and sum(g.weight for g in v.groups if g.group in groups)>.15};faces=[list(p.vertices)for p in body.data.polygons if all(i in ids for i in p.vertices)];foot_tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],faces);query=edge if foot_material_local is None else rig.pose.bones['foot_r'].matrix@foot_material_local;hit,normal,_,_=foot_tree.find_nearest(query);contact=hit+normal*.004
    weight=smooth((t-.40)/.15)
    if s.get('foot_contact',False):
     if foot_material_local is None:foot_material_local=rig.pose.bones['foot_r'].matrix.inverted()@contact
     last_foot_contact=contact.copy();frame_foot.append({'bone':'foot_r','u':u,'v':v,'contact':list(contact)})
   elif last_foot_contact is not None:
    contact=Vector((last_foot_contact.x,last_foot_contact.y,edge.z));weight=1-smooth((t-1.05)/.40)
   else:contact=edge;weight=0
   delta=(contact-edge)*weight
   for rr in range(ROWS-9,ROWS):
    for cc in range(round(u*(COLS-1))-6,round(u*(COLS-1))+7):
     if 0<=cc<COLS:points[rr*COLS+cc]+=delta*math.exp(-((cc-u*(COLS-1))/4)**2-((rr-(ROWS-1))/5)**2)
  for index,side in enumerate(['l','r']):
   u=s['cols'][index];v=s['rows'][index];held=s['held'][index];release=s.get('release',0);reach=s.get('hand_reach',[s.get('reach',1)]*2)[index]
   if label=='Wear'and side=='l':
    transfer=smooth((t-2.0)/.7);u=.30*transfer;held=(t<2.0 or 2.7<t<5.7)
   point=sample(points,u,v)
   if label=='Fold'and side=='l'and 4.85<t<5.35:
    transfer_left=smooth((t-4.85)/.50);point=sample(points,29/96,1).lerp(sample(points,1,1),transfer_left);outward=Vector((point.x-center.x,point.y-center.y,0)).normalized();point+=outward*.035*math.sin(math.pi*transfer_left)
   normal=Vector((0,1,0))
   if label=='Fold':normal=Vector((center.x-point.x,center.y-point.y,0)).normalized()
   # Outward approach while a hand regrips; one opposite hand remains attached.
   free_arc=.025*math.sin(math.pi*s.get('regrip',0))if not held else 0;point.y-=free_arc
   goal=point.copy();amount=reach*(1-release)
   if label=='Wear'and side=='l'and 2<t<2.7:amount=abs(2*(t-2)/.7-1);goal.y-=.035*math.sin(math.pi*(t-2)/.7)
   if not held and 'regrip'in s:
    f=s['regrip'];amount=abs(2*f-1)if side=='r'else abs(2*(f-.5))
   if label=='Fold':
    if side=='r'and 3.0<t<3.8:goal.z=max(goal.z,waist-.12);goal+=Vector((point.x-center.x,point.y-center.y,0)).normalized()*.035*math.sin(math.pi*s['transfer']);amount=abs(2*s['transfer']-1)
    goal=relaxed[side].lerp(goal,reach)
   if label=='Unfold'and t<.8:goal=relaxed[side].lerp(goal,reach)
   if release>0:goal=goal.lerp(relaxed[side],release)
   rest_amount=release if release>0 else 1-reach if label in ['Fold','Unfold']else 0
   if label=='Fold'and side=='l'and 4.85<t<5.35:amount=abs(2*smooth((t-4.85)/.50)-1)
   if label=='Fold'and side=='l'and t>6.25:amount*=1-.55*smooth((t-6.25)/.40)
   contact,error=set_hand(pose,side,goal,amount,held,normal,rest_amount,1.30 if label=="Wear"else 1.18+1.05*s["root"])
   if held:
    limits['maximum_grip_error_m']=max(limits['maximum_grip_error_m'],error)
    # Sub-centimetre local fit, no whole-garment expansion.
    delta=contact-sample(points,u,v)
    if delta.length<.012:
     cx=u*(COLS-1);ry=v*(ROWS-1)
     for rr in range(max(0,int(ry)-2),min(ROWS,int(ry)+4)):
      for cc in range(max(0,int(cx)-2),min(COLS,int(cx)+4)):
       w=math.exp(-((cc-cx)/2.0)**2-((rr-ry)/2.0)**2);points[rr*COLS+cc]+=delta*w
    frame_grips.append({'hand':side,'u':u,'v':v,'contact':list(contact),'error_m':error})
  leg_lifts.append(s.get('foot_lift',0));foot_pins.append(frame_foot);posture_roots.append(s['root']);ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());support_radii.append(max(math.hypot(ev.data.vertices[v.index].co.x-center.x,ev.data.vertices[v.index].co.y-center.y)for v in body.data.vertices if v.index in allowed and v.co.z<waist+.025))
  poses.append(pose);grips.append(frame_grips);shirt_lifts.append(s['shirt_lift']);values.extend(x for p in points for x in(p.x,p.z,-p.y))
  if frame%30==0:print('DRESSING_BUILD',label,frame,count,'fit',round(fit,4),'grip',round(limits['maximum_grip_error_m'],4),flush=True)
 if stop<count:
  values.frombytes(suffix_bytes);poses.extend(suffix_motion['frames'][stop:]);grips.extend(suffix_profile['grips'][stop:]);shirt_lifts.extend(suffix_profile['shirt_lift'][stop:]);posture_roots.extend(suffix_profile['posture_roots'][stop:]);support_radii.extend(suffix_profile['support_radii'][stop:]);leg_lifts.extend(suffix_profile['leg_lifts'][stop:]);foot_pins.extend(suffix_profile['foot_pins'][stop:])
  for key in limits:limits[key]=max(limits[key],suffix_profile['limits'][key])
 clip={'label':label,'fps':30,'frames':poses,'loop':False,'provenance':'Authored reference-based dressing study'};(folder/f'{label}-motion.json').write_text(json.dumps(clip,separators=(',',':')));(folder/f'{label.lower()}.bin').write_bytes(values.tobytes());info={'label':label,'fps':30,'file':f'{args.output}/{label.lower()}.bin','cols':COLS,'rows':ROWS,'frames':count,'duration':duration,'folded':label!='Wear','inner_columns':0,'construction':'single-rectangular-wrap','kara_column':COLS-1,'physical_hem_border':True,'loop':False,'phases':PHASES[label],'grips':grips,'shirt_lift':shirt_lifts,'posture_roots':posture_roots,'support_radii':support_radii,'leg_lifts':leg_lifts,'foot_pins':foot_pins,'shirt_tuck':[tuck_amount(label,f/30)for f in range(count)],'limits':limits,'solver':'Authored continuous sheet and actual-body contact guides; not free cloth simulation','validated_contacts':False};(folder/f'{label}.json').write_text(json.dumps(info,separators=(',',':')));print('DRESSING_CLIP_READY',label,limits,flush=True)
for label in ['Wear','Fold','Unfold']:
 p=folder/f'{label}-motion.json'
 if p.exists():manifest.append(json.loads(p.read_text()))
if not args.no_manifest:(R/'assets/dressing-clips.json').write_text(json.dumps(manifest,separators=(',',':')));print('DRESSING_ACTIONS_READY',flush=True)
