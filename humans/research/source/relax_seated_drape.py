"""Separate static pose milestone: physically relax an authored, covered lap.
Never writes any accepted animation cache. Output is for a locked-pose preview.
"""
import bpy,sys,json,array,math,hashlib
from pathlib import Path
from mathutils import Vector
calibrated='--calibrated'in sys.argv
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from actor_finish import lower_garment_collider
rig,body,shirt,clips,h,scene,cam=prepare_actor();clip=next(c for c in clips if c['label']=='Floor');f=round(.85*(len(clip['frames'])-1));apply_pose(rig,clip['frames'][f]);bpy.context.view_layer.update();rig.animation_data_clear();collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,h);collider.collision.thickness_outer=.0015;collider.collision.thickness_inner=.0015;collider.collision.use_normal=True
info=json.loads((R/'assets/drape-pilots/Floor-long.json').read_text());a=array.array('f');a.frombytes((R/'assets'/info['file']).read_bytes());cols=info['cols'];rows=info['rows'];inner=info['inner_columns'];stride=cols*rows*3;pts=[Vector((a[f*stride+i],-a[f*stride+i+2],a[f*stride+i+1]))for i in range(0,stride,3)];faces=[]
for row in range(rows-1):
 for col in range(cols):
  if col==inner-1:b=row*cols
  elif col==cols-1:continue
  else:b=row*cols+col+1
  k=row*cols+col;faces.extend([(k,b+cols,b),(k,k+cols,b+cols)])
mesh=bpy.data.meshes.new('Seated cotton lap');mesh.from_pydata(pts,[],faces);mesh.update();obj=bpy.data.objects.new('Static drape study',mesh);bpy.context.collection.objects.link(obj);basis=obj.shape_key_add(name='Covered lap');rest=obj.shape_key_add(name='Cotton ease');waist=sum(pts[:inner],Vector())/inner
for v,p in zip(rest.data,pts):v.co=waist+(p-waist)*1.035
pin=obj.vertex_groups.new(name='Secured waist and light lap friction')
for row in range(rows):
 for col in range(cols):pin.add([row*cols+col],1. if row==0 else .5 if row==1 else .025,'REPLACE')
cloth=obj.modifiers.new('Cotton settling','CLOTH');s=cloth.settings;s.quality=12 if calibrated else 18;s.mass=.45/len(pts)if calibrated else .12;s.tension_stiffness=35;s.compression_stiffness=25;s.shear_stiffness=15;s.bending_stiffness=.0002 if calibrated else .012;s.vertex_group_mass=pin.name;s.pin_stiffness=25;s.rest_shape_key=rest;s.air_damping=.02 if calibrated else 5;s.tension_damping=15;s.compression_damping=15;s.shear_damping=15;c=cloth.collision_settings;c.use_collision=True;c.distance_min=.0015;c.collision_quality=8 if calibrated else 12;c.use_self_collision=True;c.self_distance_min=.0015;c.self_friction=6
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,-.2,.001));mat=bpy.context.object;mat.scale=(1.25,1.15,.004);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);mat.modifiers.new('Mat','COLLISION');mat.collision.thickness_outer=.001;mat.collision.thickness_inner=.001
scene.frame_start=1;scene.frame_end=121;cloth.point_cache.frame_start=1;cloth.point_cache.frame_end=121
for frame in range(1,122):
 scene.frame_set(frame);ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get());result=[v.co.copy()for v in ev.data.vertices];extent=max(abs(v)for p in result for v in p);assert math.isfinite(extent)and extent<2,'Static cloth instability'
 if frame%20==0:print('STATIC_SETTLE',frame,extent,flush=True)
folder=R/('assets/static-calibrated'if calibrated else 'assets/static-pilots');folder.mkdir(exist_ok=True);flat=array.array('f',(v for p in result for v in(p.x,p.z,-p.y)));(folder/'floor-long.bin').write_bytes(flat.tobytes()*info['frames']);info.update(file=('static-calibrated/'if calibrated else 'static-pilots/')+'floor-long.bin',vertex_mass_kg=s.mass,total_mass_kg=s.mass*len(pts),solver='Authored seated lap relaxed with Blender cotton contacts; fixed pose only',static_pose_phase=.85,static_drape=True,drape_source_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest());(folder/'Floor-long.json').write_text(json.dumps(info,indent=2));print('STATIC_SEATED_DRAPE_READY',flush=True)
