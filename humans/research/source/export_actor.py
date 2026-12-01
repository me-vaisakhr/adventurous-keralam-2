import bpy,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import create_action,apply_pose
rig,body,shirt,clips,height,scene,cam=prepare_actor()
from shirt_variants import make_shirt_variants
variants=make_shirt_variants(shirt,rig)
from shirt_front_tuck import tuck_shirt_front
for original in [shirt,*variants]:
 folded=original.copy();folded.data=original.data.copy();folded.name=original.name+'Folded';bpy.context.collection.objects.link(folded);tuck_shirt_front(folded)
references=[]
for clip in clips:
 reference={'label':clip['label'],'frames':[]}
 for i,pose in enumerate(clip['frames']):
  apply_pose(rig,pose);bpy.context.view_layer.update()
  low=min(v.co.z for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices)
  if clip['label']=='Walk':assert abs(low-.003)<.0005,(i,low)
  joints={}
  for name in ['pelvis','head','hand_l','hand_r','foot_l','foot_r','ball_l','ball_r']:
   p=rig.pose.bones[name].head;joints[name]=[p.x,p.z,-p.y]
  reference['frames'].append({'joints':joints,'lowest_sole':low})
 references.append(reference)
(ROOT/'assets/joint-reference.json').write_text(json.dumps(references))
(ROOT/'assets/recorded-clips.json').write_text(json.dumps(clips,separators=(',',':')))
for action in list(bpy.data.actions):bpy.data.actions.remove(action)
for clip in clips:create_action(rig,clip)
bpy.ops.object.select_all(action='DESELECT')
for name in ['StudyRig','StudyBody','StudyShirt','StudyShirtRolled','StudyShirtShort','StudyShirtFolded','StudyShirtRolledFolded','StudyShirtShortFolded','Eyes','Brows','Hair']:bpy.data.objects[name].select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(ROOT/'assets/recorded-actor.glb'),export_format='GLB',use_selection=True,export_apply=True,export_animations=True,export_animation_mode='ACTIONS',export_frame_range=False,export_force_sampling=True,export_morph=False)
print('ACTOR_EXPORT_READY',[(r['label'],len(r['frames']))for r in references],flush=True)
