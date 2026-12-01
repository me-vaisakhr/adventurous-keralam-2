"""Build a morphable clothed adult from installed CC0 MPFB system assets."""
import bpy,addon_utils,sys,json,numpy as np,hashlib,os
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'source'))
FEMALE=os.environ.get('HUMAN_VARIANT','male')=='female'
STEM='configurable-female' if FEMALE else 'configurable-human'
addon_utils.enable('bl_ext.user_default.mpfb',default_set=False)
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.targetservice import TargetService as T
from bl_ext.user_default.mpfb.services.clothesservice import ClothesService as C
from bl_ext.user_default.mpfb.services.rigservice import RigService as R
from bl_ext.user_default.mpfb.services.locationservice import LocationService as L
from bl_ext.user_default.mpfb.entities.objectproperties import HumanObjectProperties as P
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
DATA=Path(L.get_user_data());TARGET=Path(L.get_mpfb_data('targets'))
macro=T.get_default_macro_info_dict();macro.update(gender=.05 if FEMALE else .90,age=.55,muscle=.45,weight=.45);macro['race']={'asian':.65,'african':.20,'caucasian':.15}
body=H.create_human(macro_detail_dict=macro);body.name='HumanBody'
rig=H.add_builtin_rig(body,'game_engine');rig.name='HumanRig'
skin='young_asian_female' if FEMALE else 'young_asian_male'
H.set_character_skin(str(DATA/('skins/'+skin+'/'+skin+'.mhmat')),body,skin_type='MAKESKIN')
assets=[];sources=[]
for name,kind,fragment in [
 ('EverydayClothes','Clothes','clothes/female_casualsuit01/female_casualsuit01.mhclo' if FEMALE else 'clothes/male_casualsuit01/male_casualsuit01.mhclo'),
 ('Eyes','Eyes','eyes/low-poly/low-poly.mhclo'),
 ('Brows','Eyebrows','eyebrows/eyebrow001/eyebrow001.mhclo'),
 ('HairShort','Hair','hair/short04/short04.mhclo'),
 ('HairLong','Hair','hair/braid01/braid01.mhclo')]:
 path=DATA/fragment
 assert 'CC0' in path.read_text(),path
 obj=H.add_mhclo_asset(str(path),body,asset_type=kind,subdiv_levels=0)
 obj.name=name
 if obj.data.shape_keys:T.bake_targets(obj)
 assets.append(obj);sources.append({'asset':fragment,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'license':'CC0-1.0'})
 print('ASSET',name,len(obj.data.vertices),flush=True)
objects=[body]+assets

def coords(obj):
 if obj==body:
  key=obj.shape_key_add(name='capture',from_mix=True);a=np.empty(len(key.data)*3,np.float32);key.data.foreach_get('co',a);obj.shape_key_remove(key);return a
 a=np.empty(len(obj.data.vertices)*3,np.float32);obj.data.vertices.foreach_get('co',a);return a
baseline={o.name:coords(o)for o in objects}
body_ids=[v.index for v in body.data.vertices if any(g.group==body.vertex_groups['body'].index and g.weight>.5 for g in v.groups)]
body_points=baseline[body.name].reshape(-1,3)[body_ids]
(ROOT/('assets/'+STEM+'-dimensions.json')).write_text(json.dumps({'height':float(body_points[:,2].max()-body_points[:,2].min()),'ground':float(body_points[:,2].min())}))
def joint_frames():
 from mathutils import Matrix
 # Blender Z-up to Godot Y-up; matrices are serialized by columns.
 convert=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))
 return {b.name:[round(float(x),7)for column in (convert@b.matrix_local@convert.inverted()).col for x in column]for b in rig.data.bones}
joint_fits={'basis':joint_frames(),'morphs':{}}
variants={o.name:{}for o in objects}
def apply_macro(values):
 for key in body.data.shape_keys.key_blocks:key.value=0
 info=dict(macro);info.update(values)
 for key,value in info.items():
  if key!='race':P.set_value(key,value,entity_reference=body)
 T.reapply_macro_details(body)

spec=[]
for key,field,lo,hi in [('Build','weight',.20,.75),('Muscle','muscle',.15,.85),('Frame','proportions',.35,.65),('Maturity','age',.50,.85)]:
 spec.extend([(key+'Minus',{field:lo},None),(key+'Plus',{field:hi},None)])
for key,target in [('Shoulders','torso/measure-shoulder-dist'),('Waist','torso/measure-waist-circ'),('Hips','hip/hip-scale-horiz')]:
 spec.extend([(key+'Minus',{},str(TARGET/(target+'-decr.target.gz'))),(key+'Plus',{},str(TARGET/(target+'-incr.target.gz')))])
for name,values,target in spec:
 apply_macro(values)
 if target:T.load_target(body,target,weight=.45,name='extra_'+name)
 bpy.context.view_layer.update()
 R.refit_existing_armature(rig,body)
 joint_fits['morphs'][name]=joint_frames()
 for obj in assets:C.fit_clothes_to_human(obj,body)
 for obj in objects:variants[obj.name][name]=coords(obj)
 print('MORPH',name,flush=True)
apply_macro({});bpy.context.view_layer.update();R.refit_existing_armature(rig,body)
(ROOT/('assets/'+STEM+'-joint-fits.json')).write_text(json.dumps(joint_fits,separators=(',',':')))
from tailoring import fitted_blouse,untucked_shirt
old=next(o for o in assets if o.name=='EverydayClothes')
if FEMALE:top,base,targets=fitted_blouse(body,rig,baseline[body.name],variants[body.name],body_ids)
else:top,base,targets=untucked_shirt(old,rig,baseline['EverydayClothes'],variants['EverydayClothes'],float(body_points[:,2].max()))
objects[objects.index(old)]=top;assets[assets.index(old)]=top
bpy.data.objects.remove(old,do_unlink=True);top.name='EverydayClothes'
baseline['EverydayClothes']=base;variants['EverydayClothes']=targets
from kerala_garments import create_garments
for obj,base,morphs in create_garments(body,rig,baseline[body.name],variants[body.name],body_ids,baseline['EverydayClothes'],variants['EverydayClothes']):
 objects.append(obj);baseline[obj.name]=base;variants[obj.name]=morphs
# Compact lattices retain all body fits for both runtime fabric panels.
def cloth_lattice(name,rows,cols,row_step,col_step):
 ids=[r*cols+c for r in range(0,rows,row_step) for c in range(0,cols,col_step)]
 def points(values):
  return [[round(float(x),6),round(float(z),6),round(float(-y),6)] for x,y,z in values.reshape(-1,3)[ids]]
 return {'rows':len(range(0,rows,row_step)),'cols':len(range(0,cols,col_step)),
  'upper':name=='Neriyathu','points':points(baseline[name]),
  'morphs':{key:points(value) for key,value in variants[name].items()}}
cloth_data=cloth_lattice('Mundu',49,97,3,3)
cloth_data['upper_drape']=cloth_lattice('Neriyathu',81,33,4,2)
(ROOT/('assets/'+STEM+'-cloth.json')).write_text(json.dumps(cloth_data,separators=(',',':')))
# Rebuild a clean, named blend-shape set on every fitted component.
for obj in objects:
 if obj.data.shape_keys:obj.shape_key_clear()
 obj.data.vertices.foreach_set('co',baseline[obj.name]);obj.data.update();obj.shape_key_add(name='Basis')
 for name,_,_ in spec:
  key=obj.shape_key_add(name=name);key.data.foreach_set('co',variants[obj.name][name]);key.value=0
 # Export geometry masks explicitly in edit mode; keep all morph vertex mappings aligned.
 masks=[m for m in obj.modifiers if m.type=='MASK']
 if masks:
  keep=set(range(len(obj.data.vertices)))
  for modifier in masks:
   group=obj.vertex_groups.get(modifier.vertex_group)
   if not group:continue
   ids={v.index for v in obj.data.vertices if any(g.group==group.index and g.weight>.5 for g in v.groups)}
   keep &= (set(range(len(obj.data.vertices)))-ids if modifier.invert_vertex_group else ids)
  # Trousers are cropped away: their body-occlusion mask must not delete legs.
  if obj==body:keep |= {i for i in body_ids if baseline[body.name].reshape(-1,3)[i,2]<float(body_points[:,2].max())*(.86 if FEMALE else .575)}
  bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
  bpy.context.scene.tool_settings.mesh_select_mode=(True,False,False)
  for polygon in obj.data.polygons:polygon.select=False
  for edge in obj.data.edges:edge.select=False
  for v in obj.data.vertices:v.select=v.index not in keep
  bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.delete(type='VERT');bpy.ops.object.mode_set(mode='OBJECT')
  for modifier in masks:obj.modifiers.remove(modifier)
 for poly in obj.data.polygons:poly.use_smooth=True
 # One subdivision level supplies smooth silhouettes without capsule-like body pieces.
 sub=obj.modifiers.new('Surface finish','SUBSURF');sub.levels=1;sub.render_levels=1
for mat in bpy.data.materials:
 if mat.use_nodes:
  for node in mat.node_tree.nodes:
   if node.type=='BSDF_PRINCIPLED':
    node.inputs['Roughness'].default_value=.52
    node.inputs['Metallic'].default_value=0
for obj in assets:
 if obj.name=='HairLong':obj.hide_render=True # Godot selects styles explicitly.
from contact_samples import export_contacts
export_contacts(body,ROOT/('assets/'+STEM+'-joint-fits.json'))
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/('source/'+STEM+'.blend')))
# Subdivision during GLTF export would discard morphs: keep the editable modifier only in .blend.
for obj in objects:
 for modifier in list(obj.modifiers):
  if modifier.type=='SUBSURF':obj.modifiers.remove(modifier)
bpy.ops.object.select_all(action='DESELECT');rig.select_set(True)
for obj in objects:obj.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(ROOT/('assets/'+STEM+'.glb')),export_format='GLB',use_selection=True,export_apply=False,export_animations=False,export_morph=True,export_morph_normal=True,export_skins=True,export_extras=False)
(ROOT/('assets/'+STEM+'-provenance.json')).write_text(json.dumps({'source':'MakeHuman/MPFB CC0 system assets','base':'hm08','rig':'game_engine','assets':sources,'morphs':[s[0]for s in spec],'adult_only':True,'adult_age_macro_range':[.50,.85],'adult_age_macro_baseline':.55},indent=2))
print('HUMAN_BUILD_DONE',flush=True)
