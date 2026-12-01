"""Experimental physical refinement of a validated, anatomy-following guide.
Writes a separate pilot; never replaces the normal wardrobe profile.
"""
import bpy,sys,json,array,math,copy,hashlib,argparse
from pathlib import Path
from mathutils import Vector
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import create_action
from actor_finish import lower_garment_collider
parser=argparse.ArgumentParser();parser.add_argument('--clip',default='Floor');parser.add_argument('--garment',default='long');args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
rig,body,shirt,clips,height,scene,cam=prepare_actor();clip=next(c for c in clips if c['label']==args.clip);info=json.loads((R/'assets/wardrobe'/f'{args.clip}-{args.garment}.json').read_text());a=array.array('f');a.frombytes((R/'assets'/info['file']).read_bytes());cols=info['cols'];rows=info['rows'];inner=info['inner_columns'];stride=cols*rows*3;count=len(clip['frames']);assert len(a)==stride*count
collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,height);collider.collision.thickness_outer=.0015;collider.collision.thickness_inner=.0015;collider.collision.use_normal=True
for obj in bpy.data.objects:
 if obj.collision and any(m.type=='COLLISION'for m in obj.modifiers)and obj!=collider:obj.collision.thickness_outer=.001;obj.collision.thickness_inner=.001

def box(name,center,size):
 bpy.ops.mesh.primitive_cube_add(size=1,location=center);obj=bpy.context.object;obj.name=name;obj.scale=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);obj.modifiers.new('Cloth support','COLLISION');obj.collision.thickness_outer=.001;obj.collision.thickness_inner=.001;obj.collision.use_normal=True
prop=clip.get('prop',{});x,z,ny=prop.get('position',[0,0,0])
if prop.get('kind')in ['table','chair']:box('Support top',(x,-ny,z-.022),(prop['width'],prop['depth'],.044))
if prop.get('kind')=='mat':box('Thin mat',(x,-ny,z),(1.25,1.15,prop.get('thickness',.004)))
def flat(frame):return array.array('f',(v for i in range(0,stride,3)for v in(a[frame*stride+i],-a[frame*stride+i+2],a[frame*stride+i+1])))
start=flat(0);points=[tuple(start[i:i+3])for i in range(0,stride,3)];faces=[]
for row in range(rows-1):
 for col in range(inner):
  i=row*cols+col;j=row*cols+(col+1)%inner;faces.append((i+cols,j+cols,j,i))
 for col in range(inner,cols-1):
  i=row*cols+col;faces.append((i+cols,i+cols+1,i+1,i))
mesh=bpy.data.meshes.new('Guided cotton');mesh.from_pydata(points,[],faces);mesh.update();obj=bpy.data.objects.new('Physical cloth refinement',mesh);bpy.context.collection.objects.link(obj);obj.shape_key_add(name='Dressed neutral')
warm=45
for f in range(1,count):
 key=obj.shape_key_add(name='Guide %03d'%f);key.data.foreach_set('co',flat(f));key.value=0;key.keyframe_insert('value',frame=warm+f);key.value=1;key.keyframe_insert('value',frame=warm+f+1);key.value=0;key.keyframe_insert('value',frame=warm+f+2)
for curve in obj.data.shape_keys.animation_data.action.fcurves if hasattr(obj.data.shape_keys.animation_data.action,'fcurves')else []:
 for point in curve.keyframe_points:point.interpolation='LINEAR'
# Blender 5 actions store curves in channel bags.
for layer in obj.data.shape_keys.animation_data.action.layers:
 for strip in layer.strips:
  for bag in strip.channelbags:
   for curve in bag.fcurves:
    for point in curve.keyframe_points:point.interpolation='LINEAR'
pin=obj.vertex_groups.new(name='Waist and weak drape guides')
for row in range(rows):
 for col in range(cols):
  weight=1 if row==0 else .8 if row==1 else .3 if row==2 else .045
  if info['folded']and col>=inner:weight=max(weight,.65 if row/(rows-1)>.5 else .12)
  pin.add([row*cols+col],weight,'REPLACE')
cloth=obj.modifiers.new('Millimetre cotton dynamics','CLOTH');s=cloth.settings;s.quality=14;s.mass=.12;s.tension_stiffness=30;s.compression_stiffness=25;s.shear_stiffness=15;s.bending_stiffness=.008;s.vertex_group_mass=pin.name;s.pin_stiffness=40;s.air_damping=3;s.tension_damping=10;s.compression_damping=10;s.shear_damping=10
c=cloth.collision_settings;c.use_collision=True;c.distance_min=.0015;c.collision_quality=10;c.use_self_collision=True;c.self_distance_min=.0015;c.self_friction=4
poses=[copy.deepcopy(clip['frames'][0])for _ in range(warm)]+clip['frames'];rig.animation_data_clear();create_action(rig,{'label':'Guided cloth','frames':poses});scene.frame_start=1;scene.frame_end=len(poses);cloth.point_cache.frame_start=1;cloth.point_cache.frame_end=len(poses);result=array.array('f')
for frame in range(len(poses)):
 scene.frame_set(frame+1);ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get());pts=[v.co.copy()for v in ev.data.vertices];extent=max(abs(v)for p in pts for v in p);assert math.isfinite(extent)and extent<4,'Physics refinement exploded'
 if frame>=warm:result.extend(v for p in pts for v in(p.x,p.z,-p.y))
 if frame%30==0:print('PHYSICAL_GUIDE',args.clip,args.garment,frame,len(poses),extent,flush=True)
assert len(result)==stride*count
folder=R/'assets/physics-pilots';folder.mkdir(exist_ok=True);file=f'{args.clip.lower()}-{args.garment}.bin';(folder/file).write_bytes(result.tobytes());info.update(file='physics-pilots/'+file,solver='Blender cloth driven by weak anatomical guides; millimetre contacts',experimental=True,motion_digest=hashlib.sha256(json.dumps(clip['frames'],separators=(',',':')).encode()).hexdigest());(folder/f'{args.clip}-{args.garment}.json').write_text(json.dumps(info,indent=2));print('PHYSICAL_PILOT_READY',flush=True)
