"""Offline cotton with waist goals bound directly to evaluated skin triangles.
No armature is applied to the cloth: goal positions have a single deformation
path, avoiding a second skeleton transform or ambiguous normalized pin weights.
"""
import bpy,sys,json,array,copy,math,time,hashlib
from pathlib import Path
from mathutils import Vector,Matrix,Quaternion
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose,create_action
folder_name=sys.argv[sys.argv.index('--folder')+1]if '--folder'in sys.argv else 'vault-bound';bend=float(sys.argv[sys.argv.index('--bend')+1])if '--bend'in sys.argv else .00004
rig,body,shirt,clips,h,scene,cam=prepare_actor();mode=sys.argv[sys.argv.index('--mode')+1]if '--mode'in sys.argv else 'long';clip=json.loads((R/'assets/contact-vault-motion.json').read_text());standing=next(c for c in clips if c['label']=='Standing')['frames'][0];apply_pose(rig,standing);bpy.context.view_layer.update();profile=json.loads((R/'assets'/('physical-contacts/Standing-long.json'if mode=='long'else 'wardrobe/Standing-folded.json')).read_text());raw=array.array('f');raw.frombytes((R/'assets'/profile['file']).read_bytes());cols=profile['cols'];rows=profile['rows'];inner=profile.get('inner_columns',0);base=[Vector((raw[i],-raw[i+2],raw[i+1]))for i in range(0,cols*rows*3,3)];faces=[]
if mode=='folded'and '--fresh-fold'in sys.argv:
 source=json.loads((R/'assets/physical-contacts/Standing-long.json').read_text());data=array.array('f');data.frombytes((R/'assets'/source['file']).read_bytes());base=[];inner=0;profile=source.copy();profile.update(folded=True,inner_columns=0,construction='physical-folded-open-wrap',angular_pattern='full-open')
 for row in range(rows):
  t=row/(rows-1);depth=2*t if t<=.5 else 2*(1-t);returned=max(0,2*t-1);rr=depth*.5*(rows-1);a=int(rr);b=min(rows-1,a+1)
  for col in range(cols):
   def point(r):i=(r*cols+col)*3;return Vector((data[i],-data[i+2],data[i+1]))
   p=point(a).lerp(point(b),rr-a);radial=Vector((p.x,p.y+.012,0));outer=max(0,min(1,(col/(cols-1)-.765)/.12));outer=outer*outer*(3-2*outer);front=max(0,-radial.normalized().y)**8*outer
   if radial.length>.00001:p+=radial.normalized()*((.0019+.0001*returned if returned>0 else 0)+.006*returned**3*front)
   p.z+=.012*returned**3*front;base.append(p)
if mode=='folded'and '--fresh-fold'in sys.argv:
 gap=min((base[r*cols+col]-base[(rows-1-r)*cols+col]).length for r in range(24)for col in range(cols));assert gap>.0018,('Fold layers start closer than collision spacing',gap);print('FOLD_INITIAL_LAYER_GAP',gap,flush=True)
if mode=='folded'and not '--fresh-fold'in sys.argv:
 for i,p in enumerate(base):
  radial=Vector((p.x,p.y+.012,0))
  if radial.length>.00001:p+=radial.normalized()*(.0025*(i//cols)/(rows-1)+(.002 if i%cols>=inner else 0))
for row in range(rows-1):
 for col in range(cols):
  if inner and col==inner-1:j=row*cols
  elif col==cols-1:continue
  else:j=row*cols+col+1
  k=row*cols+col;faces.append((k+cols,j+cols,j,k))
neutral_pelvis=rig.pose.bones['pelvis'].matrix.copy();standing=copy.deepcopy(clip['frames'][0]);apply_pose(rig,standing);bpy.context.view_layer.update();dressed_delta=rig.pose.bones['pelvis'].matrix@neutral_pelvis.inverted();base=[dressed_delta@p for p in base]
mesh=bpy.data.meshes.new('Bound continuous cotton');mesh.from_pydata(base,[],faces);mesh.update();cloth=bpy.data.objects.new('Bound vault '+mode,mesh);bpy.context.collection.objects.link(cloth);pins=cloth.vertex_groups.new(name='Direct skin waist goals');pinweights={i:1.0 for i in range(cols)};pinweights.update({cols+i:.65 for i in range(cols)})
if mode=='folded':
 for i,p in enumerate(base):
  if i//cols>=rows-2 and p.z>.90:pinweights[i]=1.0
if '--yield-front'in sys.argv:
 # A real front tuck can yield over the raised thigh. Keep the back/sides
 # attached, and retain a stronger front overlap knot instead of a rigid ring.
 # Blender applies pow4 to pin weights: .45 is a soft goal, not a hard pin.
 center=rig.pose.bones['pelvis'].head
 for i,w in list(pinweights.items()):
  p=base[i];radial=Vector((p.x-center.x,p.y-center.y,0))
  if radial.length>.00001 and -radial.normalized().y>.60:pinweights[i]=min(w,.85 if i%cols>=cols-2 else .45)
for i,w in pinweights.items():pins.add([i],w,'REPLACE')
# Bind against the actual neutral evaluated mesh and keep the complete local
# triangle offset, rather than projecting every pin to a spherical hip proxy.
ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());neutral=[v.co.copy()for v in ev.data.vertices];body.data.calc_loop_triangles();triangles=[tuple(t.vertices)for t in body.data.loop_triangles];tree=BVHTree.FromPolygons(neutral,triangles,all_triangles=True);bindings={}
def frame(a,b,c):
 x=(b-a).normalized();z=x.cross(c-a).normalized();y=z.cross(x);return Matrix((x,y,z)).transposed()
for i in pinweights:
 hit,_,face,_=tree.find_nearest(base[i]);ids=triangles[face];a,b,c=[neutral[k]for k in ids];w=barycentric_transform(hit,a,b,c,Vector((1,0,0)),Vector((0,1,0)),Vector((0,0,1)));bindings[i]=(ids,w,frame(a,b,c).inverted()@(base[i]-hit))
frames=[copy.deepcopy(standing)for _ in range(80)]
for i in range(1,81):
 t=i/80;t=t*t*t*(10+t*(-15+6*t));target=clip['frames'][0];frames.append({n:{'q':list(Quaternion(standing[n]['q']).slerp(Quaternion(target[n]['q']),t)),'p':list(Vector(standing[n]['p']).lerp(Vector(target[n]['p']),t))}for n in standing})
start=len(frames)+1;frames.extend(copy.deepcopy(clip['frames']));cloth.shape_key_add(name='Neutral draped cotton')
for i,pose in enumerate(frames,1):
 apply_pose(rig,pose);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());positions=[v.co.copy()for v in ev.data.vertices];key=cloth.shape_key_add(name='Skin goals '+str(i))
 for index,(ids,w,offset)in bindings.items():
  a,b,c=[positions[k]for k in ids];key.data[index].co=a*w.x+b*w.y+c*w.z+frame(a,b,c)@offset
 key.value=0;key.keyframe_insert('value',frame=i-1);key.value=1;key.keyframe_insert('value',frame=i);key.value=0;key.keyframe_insert('value',frame=i+1)
 if i%100==0:print('DIRECT_PIN_TARGETS',mode,i,flush=True)
for obj in list(bpy.data.objects):
 for m in list(obj.modifiers):
  if m.type in ['CLOTH','COLLISION']:obj.modifiers.remove(m)
body.modifiers.new('Actual skin collision','COLLISION');body.collision.thickness_outer=.003;body.collision.thickness_inner=.001;body.collision.cloth_friction=4
bpy.ops.mesh.primitive_plane_add(size=20);floor=bpy.context.object;floor.modifiers.new('Ground collision','COLLISION');floor.collision.thickness_outer=.002
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,.728));table=bpy.context.object;table.dimensions=(1.1,.45,.044);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);table_col=table.modifiers.new('Table collision','COLLISION');table_col.show_viewport=False;table.collision.thickness_outer=.002
modifier=cloth.modifiers.new('Directly bound cotton dynamics','CLOTH');s=modifier.settings;s.quality=16;s.mass=.30/len(base);s.tension_stiffness=60;s.compression_stiffness=60;s.shear_stiffness=35;s.bending_stiffness=bend;s.air_damping=.03;s.vertex_group_mass=pins.name;s.pin_stiffness=50;s.use_pressure=False;collision=modifier.collision_settings;collision.use_collision=True;collision.distance_min=.003;collision.collision_quality=6;collision.use_self_collision=True;collision.self_distance_min=.0008;collision.self_friction=3
create_action(rig,{'label':'Bound vault','frames':frames});scene.frame_start=1;scene.frame_end=len(frames);scene.render.fps=60;modifier.point_cache.frame_start=1;modifier.point_cache.frame_end=len(frames);out=array.array('f');began=time.monotonic()
def write_profile(done):
 folder=R/'assets'/folder_name;folder.mkdir(exist_ok=True);name='vault-'+mode+'.bin';stride=cols*rows*3;data=out if done==len(clip['frames'])else out+out[-stride:]*(len(clip['frames'])-done);target=folder/name;temp=target.with_suffix('.tmp');temp.write_bytes(data.tobytes());temp.replace(target);meta=profile.copy()
 for field in ['anatomical_support','support_reference','support_revision','support_engine_sha256','support_prop_digest','free_motion_limit_m','local_fit_guard','validation','fold_variants']:meta.pop(field,None)
 meta.update(label='Vault',file=folder_name+'/'+name,frames=len(clip['frames']),duration=clip['duration'],completed_frames=done,contact_motion=True,validated_contacts=False,experimental=True,solver='Offline Blender cloth with directly evaluated skin triangle goals',loop=False,total_mass_kg=.30,vertex_mass_kg=.30/len(base),self_collision_spacing_m=.0008,bending_stiffness=bend,pressure_enabled=False,start_pose='dressed_action_start',fold_pattern_revision=2 if '--fresh-fold'in sys.argv else 0,front_tuck_yield=('--yield-front'in sys.argv),motion_digest=hashlib.sha256(json.dumps(clip['frames'],separators=(',',':')).encode()).hexdigest());target=folder/('Vault-'+mode+'.json');temp=target.with_suffix('.tmp');temp.write_text(json.dumps(meta,indent=2));temp.replace(target)
for i in range(1,len(frames)+1):
 if i==start:table_col.show_viewport=True
 scene.frame_set(i);bpy.context.view_layer.update();ev=cloth.evaluated_get(bpy.context.evaluated_depsgraph_get());m=ev.to_mesh()
 if i>=start:out.extend(v for p in [v.co for v in m.vertices]for v in (p.x,p.z,-p.y))
 ev.to_mesh_clear()
 if i>=start and (i-start)%30==0:write_profile(i-start+1)
 if i%20==0:print('BOUND_CLOTH',mode,i,len(frames),'seconds',round(time.monotonic()-began,1),flush=True)
write_profile(len(clip['frames']));print('BOUND_VAULT_CLOTH_READY',mode,flush=True)
