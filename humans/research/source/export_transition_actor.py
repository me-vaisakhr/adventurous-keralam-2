"""Shared rig for action transitions and the corrected seated hold poses."""
import bpy,json,sys
from pathlib import Path
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import create_action
from shirt_variants import make_shirt_variants
from shirt_front_tuck import tuck_shirt_front
rig,body,shirt,clips,h,scene,cam=prepare_actor()
if '--contact-cloth'in sys.argv:
 candidate=json.loads((R/'assets/contact-vault-motion.json').read_text());clips=[candidate if c['label']=='Vault'else c for c in clips]
if ('--contact-cloth'in sys.argv or '--gestures-only'in sys.argv)and (R/'assets/gesture-standing-motion.json').exists():
 reference=json.loads((R/'assets/gesture-standing-motion.json').read_text());clips=[reference if c['label']=='Standing'else c for c in clips];(R/'assets'/('contact-motion-clips.json'if '--contact-cloth'in sys.argv else 'gesture-motion-clips.json')).write_text(json.dumps(clips,separators=(',',':')))
if '--facial-presence'in sys.argv:
 from facial_shapes import add_facial_shapes
 add_facial_shapes(body,bpy.data.objects['Eyes'],bpy.data.objects['Brows'])
variants=make_shirt_variants(shirt,rig)
for original in [shirt,*variants]:
 folded=original.copy();folded.data=original.data.copy();folded.name=original.name+'Folded';bpy.context.collection.objects.link(folded);tuck_shirt_front(folded)
for mode in ['long','folded']:
 pose=json.loads((R/'assets/seated-capture'/f'pose-{mode}.json').read_text())['pose'];clips.append({'label':'SupportedFloor'+mode,'frames':[pose,pose],'provenance':'Authored supported seated hold'})
if ('--contact-cloth'in sys.argv or '--gestures-only'in sys.argv)and (R/'assets/standing-gestures.json').exists():
 for label,data in json.loads((R/'assets/standing-gestures.json').read_text()).items():clips.append({'label':'Gesture'+label,'frames':[data['pose'],data['pose']],'provenance':'Authored reference gesture'})
if '--gestures-only' in sys.argv and (R/'assets/crossed-transition.json').exists():clips.append(json.loads((R/'assets/crossed-transition.json').read_text()))
if '--dressing'in sys.argv:
 from dressing_assets import shirt_access,shorts_underlayer,bake_shirt_shapes
 for name in ['StudyShirt','StudyShirtRolled','StudyShirtShort','StudyShirtFolded','StudyShirtRolledFolded','StudyShirtShortFolded']:
  shirt_access(bpy.data.objects[name]);bake_shirt_shapes(bpy.data.objects[name])
 shorts_underlayer(body,rig)
 clips=json.loads((R/'assets/dressing-clips.json').read_text());scene.render.fps=30
for action in list(bpy.data.actions):bpy.data.actions.remove(action)
for clip in clips:create_action(rig,clip)
bpy.ops.object.select_all(action='DESELECT')
for name in ['StudyRig','StudyBody','StudyShirt','StudyShirtRolled','StudyShirtShort','StudyShirtFolded','StudyShirtRolledFolded','StudyShirtShortFolded','Eyes','Brows','Hair']:bpy.data.objects[name].select_set(True)
if '--dressing'in sys.argv:bpy.data.objects['StudyShorts'].select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(R/'assets'/('transition-actor-dressing.glb'if '--dressing'in sys.argv else 'transition-actor-face.glb'if '--facial-presence'in sys.argv else 'transition-actor-contact.glb'if '--contact-cloth'in sys.argv else 'transition-actor-gestures.glb'if '--gestures-only'in sys.argv else 'transition-actor.glb')),export_format='GLB',use_selection=True,export_apply=True,export_animations=True,export_animation_mode='ACTIONS',export_frame_range=False,export_force_sampling=True,export_morph='--facial-presence'in sys.argv)
print('TRANSITION_ACTOR_READY',flush=True)
