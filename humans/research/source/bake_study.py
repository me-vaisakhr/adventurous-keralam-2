import bpy,sys,json,math,array,argparse
from pathlib import Path
from mathutils import Vector,Quaternion
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from recorded_motion import apply_pose,create_action
from prepare_actor import prepare_actor
from wrap_shell import make_pattern
from actor_finish import lower_garment_collider
parser=argparse.ArgumentParser();parser.add_argument('--clip',choices=['Walk','Jog'])
parser.add_argument('--experimental-folded',action='store_true',help='Unvalidated front tuck; do not ship its cache')
options=parser.parse_args(sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else [])
rig,body,shirt,clips,height,scene,cam=prepare_actor()
lower_garment_collider(bpy.data.objects['AnatomicalCollider'],height)
# Keyed poses let the collision solver evaluate the body at its internal substeps.
metadata=[]
for clip in clips:
 if clip['label']not in ['Walk','Jog']:continue
 if options.clip and clip["label"]!=options.clip:continue
 if clip['label']=='Jog'and not options.experimental_folded:
  print('SKIPPING experimental folded drape; use --experimental-folded for research only',flush=True);continue
 rig.animation_data_clear()
 neutral={}
 for name,value in clip['frames'][0].items():
  other=clip['frames'][(len(clip['frames'])-1)//2][name]
  neutral[name]={'q':list(Quaternion(value['q']).slerp(Quaternion(other['q']),.5)),'p':list(Vector(value['p']).lerp(Vector(other['p']),.5))}
 apply_pose(rig,neutral);bpy.context.view_layer.update();scene.frame_set(1)
 obj,cloth,cols,rows=make_pattern(rig,body,height,clip['label']=='Jog')
 n=len(clip['frames'])-1;warm=150;total=warm+n*3;cloth.point_cache.frame_end=total+1
 cache=[];stats=[];simulation_poses=[]
 for frame in range(1,total+2):
  if frame<=warm:
   t=max(0,min(1,(frame-90)/60));t=t*t*(3-2*t);pose={}
   for name,value in clip['frames'][0].items():pose[name]={'q':list(Quaternion(neutral[name]['q']).slerp(Quaternion(value['q']),t)),'p':list(Vector(neutral[name]['p']).lerp(Vector(value['p']),t))}
  else:pose=clip['frames'][(frame-warm-1)%n]
  simulation_poses.append(pose)
 create_action(rig,{'label':'Simulation '+clip['label'],'frames':simulation_poses})
 scene.frame_set(1)
 for frame in range(1,total+2):
  scene.frame_set(frame);deps=bpy.context.evaluated_depsgraph_get();evaluated=obj.evaluated_get(deps)
  coords=[evaluated.matrix_world@v.co for v in evaluated.data.vertices]
  if frame>=warm+n*2+1:
   cache.append([component for p in coords for component in (p.x,p.z,-p.y)])
  if frame%30==0:print('CLOTH_FRAME',clip['label'],frame,total+1,'zrange',min(p.z for p in coords),max(p.z for p in coords),flush=True)
  if frame==90:
   scene.render.filepath=str(ROOT/'review'/f"{clip['label'].lower()}-standing-fit.png");bpy.ops.render.render(write_still=True)
 # Position texture cache for a native shader, one row per recorded frame.
 flat=array.array('f',(v for row in cache for v in row));path=ROOT/'assets'/f"{clip['label'].lower()}-cloth.bin";path.write_bytes(flat.tobytes());rawdir=ROOT/'source/cache-raw';rawdir.mkdir(exist_ok=True);(rawdir/path.name).write_bytes(flat.tobytes())
 seam=(sum((a-b)**2 for a,b in zip(cache[0],cache[-1]))/(cols*rows))**.5
 metadata.append({'label':clip['label'],'file':path.name,'cols':cols,'rows':rows,'frames':len(cache),'duration':n/60,'seam_rms':seam,'inner_columns':65 if clip['label']=='Jog'else 0,'folded':clip['label']=='Jog','front_return_only':clip['label']=='Jog','construction':'experimental-front-return'if clip['label']=='Jog'else 'single-rectangular-wrap','drape_revision':'03: video-led continuous wrap'if clip['label']=='Walk'else 'experimental'})
 print('CLOTH_BAKED',clip['label'],len(cache),'seam',seam,flush=True)
 # Review actual simulated states: front/side/back at quarter cycle points.
 for i in [0,n//2]:
  frame=warm+n*2+1+i;scene.frame_set(frame)
  for view,loc in [('front',(1,-4,1.35)),('side',(4,-.2,1.3)),('back',(1,4,1.35))]:
   cam.location=loc;cam.rotation_euler=(Vector((0,0,.84))-cam.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(ROOT/'review'/f"{clip['label'].lower()}-{i}-{view}.png");bpy.ops.render.render(write_still=True)
 bpy.data.objects.remove(obj,do_unlink=True)
previous=json.loads((ROOT/'assets/cloth-clips.json').read_text())if (ROOT/'assets/cloth-clips.json').exists()else []
metadata+= [item for item in previous if item['label']not in {c['label']for c in metadata}]
metadata.sort(key=lambda item:0 if item['label']=='Walk'else 1)
(ROOT/'assets/cloth-clips.json').write_text(json.dumps(metadata,indent=2))
(ROOT/'assets/recorded-clips.json').write_text(json.dumps(clips,separators=(',',':')))
# Export native actions through glTF so basis conversion is performed by Blender's exporter.
for a in list(bpy.data.actions):bpy.data.actions.remove(a)
for clip in clips:create_action(rig,clip)
bpy.ops.object.select_all(action='DESELECT')
for name in ['StudyRig','StudyBody','StudyShirt','Eyes','Brows','Hair']:bpy.data.objects[name].select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(ROOT/'assets/recorded-actor.glb'),export_format='GLB',use_selection=True,export_apply=True,export_animations=True,export_animation_mode='ACTIONS',export_frame_range=False,export_force_sampling=True,export_morph=False)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'source/study-baked.blend'))
print('STUDY_BAKE_READY',metadata,flush=True)
