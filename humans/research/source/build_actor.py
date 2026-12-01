"""Fixed adult motion-study actor with an intact original untucked shirt."""
import bpy,addon_utils,sys,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
addon_utils.enable('bl_ext.user_default.mpfb',default_set=False)
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.targetservice import TargetService as T
from bl_ext.user_default.mpfb.services.locationservice import LocationService as L
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
data=Path(L.get_user_data())
macro=T.get_default_macro_info_dict();macro.update(gender=.9,age=.55,muscle=.5,weight=.4);macro['race']={'asian':.65,'african':.2,'caucasian':.15}
body=H.create_human(macro_detail_dict=macro);body.name='StudyBody'
rig=H.add_builtin_rig(body,'game_engine');rig.name='StudyRig'
H.set_character_skin(str(data/'skins/young_asian_male/young_asian_male.mhmat'),body,skin_type='MAKESKIN')
objects=[body]
for name,kind,relative in [('StudyShirt','Clothes','clothes/male_casualsuit03/male_casualsuit03.mhclo'),('Eyes','Eyes','eyes/low-poly/low-poly.mhclo'),('Brows','Eyebrows','eyebrows/eyebrow001/eyebrow001.mhclo'),('Hair','Hair','hair/short04/short04.mhclo')]:
 assert 'CC0' in (data/relative).read_text()
 obj=H.add_mhclo_asset(str(data/relative),body,asset_type=kind,subdiv_levels=0);obj.name=name
 if obj.data.shape_keys:T.bake_targets(obj)
 objects.append(obj)
T.bake_targets(body)
body_ids={v.index for v in body.data.vertices if any(g.group==body.vertex_groups['body'].index and g.weight>.5 for g in v.groups)}
height=max(body.data.vertices[i].co.z for i in body_ids)
for obj in objects:
 for modifier in list(obj.modifiers):
  if modifier.type in ['MASK','SUBSURF']:obj.modifiers.remove(modifier)
 bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
 bpy.context.scene.tool_settings.mesh_select_mode=(True,False,False)
 for face in obj.data.polygons:face.select=False
 for edge in obj.data.edges:edge.select=False
 for vertex in obj.data.vertices:vertex.select=(vertex.index not in body_ids)if obj==body else obj.name=='StudyShirt' and vertex.co.z<height*.50
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.delete(type='VERT');bpy.ops.object.mode_set(mode='OBJECT')
 for face in obj.data.polygons:face.use_smooth=True
 if obj==body:body_ids=set(range(len(obj.data.vertices)))
print('ACTOR_HEIGHT',height,'BODY',len(body.data.vertices),'SHIRT',len(bpy.data.objects['StudyShirt'].data.vertices),flush=True)
# Separate real anatomical collider; no helper boxes, masks or inflated primitives.
collider=body.copy();collider.data=body.data.copy();collider.name='AnatomicalCollider';bpy.context.collection.objects.link(collider)
collider.hide_render=True;collision=collider.modifiers.new('Body cloth contact','COLLISION');collider.collision.thickness_outer=.003
collider.collision.cloth_friction=5
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'source/study-actor.blend'))
(ROOT/'assets/actor-info.json').write_text(json.dumps({'height':height,'source':'MakeHuman/MPFB CC0 anatomy and male_casualsuit03 upper outfit','shirt_cut':'Jeans cropped below shirt hem; no shirt extension, rescaling or added hem polygons'},indent=2))
print('STUDY_ACTOR_DONE',flush=True)
