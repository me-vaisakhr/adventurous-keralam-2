"""Offline guided cotton dynamics with actual body/clothing/self collision.

The choreography and material grips come from the user's references plus the
explicitly authored transitions. Cache all three actions in one continuous solve.
"""
import bpy,sys,json,math,array,copy,argparse,hashlib
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import create_action,apply_pose
from dressing_assets import shirt_access,shorts_underlayer,tuck_amount,FRONT_TUCK_LIFT_M
from fitted_shirt_slot import BASIS_SEAM_CLEARANCE_M
from dressing_geometry import sample as sample_guide
parser=argparse.ArgumentParser();parser.add_argument('--fold-only',action='store_true');parser.add_argument('--clip',choices=['Fold','Unfold']);args=parser.parse_args(sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else [])
COLS=97;ROWS=49;WARM=75;FPS=30
rig,body,shirt,old,h,scene,cam=prepare_actor();shorts=shorts_underlayer(body,rig);lift=shirt_access(shirt);scene.render.fps=FPS
for obj in [body,shirt,shorts]:
 mod=obj.modifiers.new('Dressing cloth collision','COLLISION');obj.collision.thickness_outer=.001;obj.collision.thickness_inner=.001;obj.collision.cloth_friction=5
source=R/'assets/dressing-guides';dest=R/'assets/dressing';dest.mkdir(exist_ok=True)
clips=json.loads((R/'assets/dressing-clips.json').read_text());clips=[clip for clip in clips if (not args.fold_only or clip['label']!='Wear')and(not args.clip or clip['label']==args.clip)];master=[];targets=[];records=[];clip_ranges={};all_grips=[];all_foot_pins=[];profiles={};index=0
for clip in clips:
 label=clip['label'];guide_motion=json.loads((source/f'{label}-motion.json').read_text());assert clip['frames']==guide_motion['frames'],f'Stale {label} manifest: refresh dressing-clips.json from the guide motions before baking';profile=json.loads((source/f'{label}.json').read_text());profiles[label]=profile;raw=array.array('f');raw.frombytes((R/'assets'/profile['file']).read_bytes());stride=97*49*3;clip_ranges[label]=(index,len(clip['frames']))
 for f,pose in enumerate(clip['frames']):
  apply_pose(rig,pose);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());skin_tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[tuple(p.vertices)for p in ev.data.polygons])
  guide=[Vector((raw[f*stride+i],-raw[f*stride+i+2],raw[f*stride+i+1]))for i in range(0,stride,3)];points=[sample_guide(guide,c/(COLS-1),r/(ROWS-1))for r in range(ROWS)for c in range(COLS)];grips=[]
  for grip in profile['grips'][f]:
   g=copy.deepcopy(grip);g['col']=round(g['u']*(COLS-1));g['row']=round(g['v']*(ROWS-1));g['u']=g['col']/(COLS-1);g['v']=g['row']/(ROWS-1);vertex=g['row']*COLS+g['col'];pad=Vector(g['contact']);hit,normal,_,_=skin_tree.find_nearest(pad);points[vertex]=hit+normal*.004;g['contact']=list(points[vertex]);grips.append(g)
  foot_pins=[]
  for pin in profile.get('foot_pins',[[] for _ in range(profile['frames'])])[f]:
   g=copy.deepcopy(pin);g['row']=round(g['v']*(ROWS-1));g['col']=round(g['u']*(COLS-1));g['u']=g['col']/(COLS-1);g['v']=g['row']/(ROWS-1);g['hand']='foot_r';hit,normal,_,_=skin_tree.find_nearest(Vector(g['contact']));contact=hit+normal*.004;points[g['row']*COLS+g['col']]=contact;g['contact']=list(contact);foot_pins.append(g)
  master.append(pose);targets.append(points);all_grips.append(grips);all_foot_pins.append(foot_pins);records.append((label,f,profile['shirt_lift'][f]));index+=1
initial=targets[0];faces=[]
for row in range(ROWS-1):
 for col in range(COLS-1):
  a=row*COLS+col;faces.append((a+COLS,a+COLS+1,a+1,a))
mesh=bpy.data.meshes.new('Continuous rectangular cotton pattern');mesh.from_pydata(initial,[],faces);mesh.update();cloth_obj=bpy.data.objects.new('Collision simulated mundu',mesh);bpy.context.collection.objects.link(cloth_obj);cloth_obj.shape_key_add(name='Basis');rest=cloth_obj.shape_key_add(name='Flat cotton rest pattern')
waist=sum(p.z for p in initial[:COLS])/COLS;drop=sum(initial[c].z-initial[(ROWS-1)*COLS+c].z for c in range(COLS))/COLS
for i,v in enumerate(rest.data):v.co=Vector(((i%COLS)/(COLS-1)*1.75-.875,0,waist-(i//COLS)/(ROWS-1)*drop))
rest.value=0
for f,points in enumerate(targets):
 key=cloth_obj.shape_key_add(name=f'Guide {f:04d}')
 for i,p in enumerate(points):key.data[i].co=p
 at=WARM+1+f;key.value=0;key.keyframe_insert('value',frame=max(1,at-1));key.value=1;key.keyframe_insert('value',frame=at);key.value=0;key.keyframe_insert('value',frame=at+1)
 if f==0:key.value=1;key.keyframe_insert('value',frame=1);key.keyframe_insert('value',frame=WARM)
 key.value=0
print('DRESSING_SIM_GOALS_READY',len(targets),'vertices',len(initial),flush=True)
base_pin=cloth_obj.vertex_groups.new(name='Soft animation guides');base_pin.add(list(range(len(initial))),.70,'REPLACE')
def add_pin(name,weights,envelope):
 group=cloth_obj.vertex_groups.new(name=name)
 for i,w in weights.items():group.add([i],w,'REPLACE')
 mod=cloth_obj.modifiers.new(name,'VERTEX_WEIGHT_MIX');mod.vertex_group_a=base_pin.name;mod.vertex_group_b=group.name;mod.mix_mode='ADD';mod.mix_set='ALL';mod.default_weight_b=0
 for f,value in enumerate(envelope):mod.mask_constant=value;mod.keyframe_insert('mask_constant',frame=f+1)
 return mod
waist_mask={}
for col in range(COLS):
 waist_mask[col]=.75;waist_mask[COLS+col]=.4;waist_mask[2*COLS+col]=.12
waist_env=[0.0]*WARM
for label,f,_ in records:
 t=f/FPS
 if label=='Wear':weight=max(0,min(1,(t-1.5)/4.8))
 else:weight=1.0
 waist_env.append(weight)
add_pin('Retained original waist',waist_mask,waist_env)
contacts=[hands+feet for hands,feet in zip(all_grips,all_foot_pins)]
patches=sorted({(g['hand'],g['row'],g['col'])for grips in contacts for g in grips})
retained_patches={(g['hand'],g['row'],g['col'])for i,grips in enumerate(all_grips)if records[i][0]=='Fold'and 6.45<records[i][1]/FPS<6.60 for g in grips if g['hand']=='l'}
if args.clip=='Unfold':retained_patches={(g['hand'],g['row'],g['col'])for grips in all_grips for g in grips if g['hand']=='l'}
for hand,row,col in patches:
 mask={}
 for r in range(max(0,row-1),min(ROWS,row+2)):
  for c in range(max(0,col-1),min(COLS,col+2)):mask[r*COLS+c]=.75 if r==row and c==col else .18
 active=[]
 for i,grips in enumerate(contacts):
  label,f,_=records[i];held=any(g['hand']==hand and g['row']==row and g['col']==col for g in grips)
  retained=(hand,row,col)in retained_patches and row==ROWS-1 and ((label=='Fold'and f/FPS>=6.9)or(label=='Unfold'and f/FPS<1.10))
  active.append(float(held or retained))
 envelope=[active[0]]*WARM
 for i in range(len(active)):
  envelope.append(max(active[i],sum(active[max(0,min(len(active)-1,i+k))]for k in [-1,0,1])/3))
 add_pin(f'{hand} material grip {row:02d} {col:02d}',mask,envelope)
cloth=cloth_obj.modifiers.new('Cotton body self and garment contacts','CLOTH');s=cloth.settings;s.quality=6;s.mass=.30/len(initial);s.tension_stiffness=45;s.compression_stiffness=20;s.shear_stiffness=20;s.bending_stiffness=.012;s.air_damping=.3;s.tension_damping=3;s.compression_damping=3;s.shear_damping=3;s.vertex_group_mass=base_pin.name;s.pin_stiffness=15;s.rest_shape_key=rest;s.use_pressure=False
c=cloth.collision_settings;c.use_collision=True;c.distance_min=.002;c.collision_quality=5;c.use_self_collision=True;c.self_distance_min=.003;c.self_friction=5
poses=[master[0]]*WARM+master;create_action(rig,{'label':'Dressing physics master','frames':poses,'provenance':'Authored reference dressing'})
tuck=shirt.data.shape_keys.key_blocks['DressingTuck']
for i,(label,f,value)in enumerate([(records[0])]*WARM+records):
 lift.value=value;lift.keyframe_insert('value',frame=i+1);tuck.value=tuck_amount(label,f/FPS);tuck.keyframe_insert('value',frame=i+1)
# All guide/mask curves must interpolate smoothly between their sampled goals.
for action in bpy.data.actions:
 for layer in action.layers:
  for strip in layer.strips:
   for bag in strip.channelbags:
    for curve in bag.fcurves:
     for key in curve.keyframe_points:key.interpolation='LINEAR'
scene.frame_start=1;scene.frame_end=len(poses);cloth.point_cache.frame_start=1;cloth.point_cache.frame_end=len(poses);scene.frame_set(1);buffers={label:array.array('f')for label in profiles};last_points=None
for f in range(len(poses)):
 scene.frame_set(f+1);ev=cloth_obj.evaluated_get(bpy.context.evaluated_depsgraph_get());points=[v.co.copy()for v in ev.data.vertices]
 assert len(points)==COLS*ROWS
 extent=max(abs(x)for p in points for x in p);assert math.isfinite(extent)and extent<3,'Cloth solve exploded'
 if f>=WARM:
  label,local,_=records[f-WARM];buffers[label].extend(x for p in points for x in(p.x,p.z,-p.y));last_points=points
  if local%30==0:
   (dest/(label.lower()+'.partial.bin')).write_bytes(buffers[label].tobytes());print('DRESSING_COTTON_SIM',label,local,profiles[label]['frames'],'extent',round(extent,3),flush=True)
 if f%30==0 and f<WARM:print('DRESSING_COTTON_WARM',f,WARM,flush=True)
for label,profile in profiles.items():
 values=buffers[label];count=len(values)//(COLS*ROWS*3);assert count==profile['frames'];(dest/(label.lower()+'.bin')).write_bytes(values.tobytes());new=copy.deepcopy(profile);new.update(cols=COLS,rows=ROWS,file=f'dressing/{label.lower()}.bin',kara_column=COLS-1,solver='Blender offline guided cotton with rendered body, shorts, shirt and self collision',simulation={'quality':6,'collision_quality':5,'total_mass_kg':.30,'per_vertex_mass_kg':s.mass,'pressure':False,'rest_pattern_width_m':1.75,'guide_weight':.70,'warm_frames':WARM},validated_contacts=False)
 new['simulation']['shirt_collider_fit']={'basis_clearance_m':BASIS_SEAM_CLEARANCE_M,'front_tuck_lift_m':FRONT_TUCK_LIFT_M}
 new['simulation']['source_guide_sha256']=hashlib.sha256((R/'assets'/profile['file']).read_bytes()).hexdigest();new['simulation']['source_motion_sha256']=hashlib.sha256((source/f'{label}-motion.json').read_bytes()).hexdigest();new['shirt_tuck']=[tuck_amount(label,f/FPS)for f in range(count)];start,n=clip_ranges[label];new['grips']=all_grips[start:start+n];new['foot_pins']=all_foot_pins[start:start+n];(dest/(label+'.json')).write_text(json.dumps(new,separators=(',',':')));(dest/(label+'-motion.json')).write_bytes((source/(label+'-motion.json')).read_bytes())
print('DRESSING_COTTON_SIM_READY',flush=True)
