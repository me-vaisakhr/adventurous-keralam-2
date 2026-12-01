import bpy,sys,json,math,array
from pathlib import Path
from mathutils import Vector,Quaternion
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from recorded_motion import apply_pose,create_action
from stride_warp import adapt_walk
from walk_posture import upright_walk
from scene_setup import setup_scene,material
from actor_finish import shirt_ease,relaxed_hands,opaque_surfaces

def prepare_actor():
 bpy.ops.wm.open_mainfile(filepath=str(ROOT/'source/study-motion.blend'))
 rig=bpy.data.objects['StudyRig'];rig.animation_data_clear();body=bpy.data.objects['StudyBody'];shirt=bpy.data.objects['StudyShirt']
 height=json.loads((ROOT/'assets/actor-info.json').read_text())['height'];clips=json.loads((ROOT/'source/base-clips.json').read_text())
 # Remove the separate jeans component. Preserve the entire connected shirt, including its original hem.
 m=shirt.data;adj=[set()for v in m.vertices]
 for e in m.edges:a,b=e.vertices;adj[a].add(b);adj[b].add(a)
 remaining=set(range(len(m.vertices)));parts=[]
 while remaining:
  start=remaining.pop();part={start};todo=[start]
  while todo:
   for v in adj[todo.pop()]:
    if v in remaining:remaining.remove(v);part.add(v);todo.append(v)
  parts.append(part)
 keep=max(parts,key=len)
 bpy.ops.object.select_all(action='DESELECT');shirt.select_set(True);bpy.context.view_layer.objects.active=shirt;bpy.context.scene.tool_settings.mesh_select_mode=(True,False,False)
 for p in m.polygons:p.select=False
 for e in m.edges:e.select=False
 for v in m.vertices:v.select=v.index not in keep
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.delete(type='VERT');bpy.ops.object.mode_set(mode='OBJECT')
 sub=shirt.modifiers.new('Original shirt smooth tailoring','SUBSURF');sub.levels=2;sub.render_levels=2
 # Keep the authored fabric texture, seams and buttons.
 scene,cam=setup_scene();scene.render.fps=60
 adapt_walk(rig,clips)
 upright_walk(rig,clips)
 shirt_ease(shirt);relaxed_hands(rig,clips)
 from locomotion_finish import finish_locomotion
 finish_locomotion(rig,clips)
 opaque_surfaces([body,shirt,bpy.data.objects["Eyes"]])
 # Evaluate actual sole positions before baking, using the complete skin, not an inflated collider.
 for clip in clips:
  for i,pose in enumerate(clip['frames']):
   apply_pose(rig,pose);bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get();evaluated=body.evaluated_get(deps)
   low=min(v.co.z for v in evaluated.data.vertices)
   source=clip['source_frames'][i]
   source_low=min(source[n][2]for n in ['ltoes','rtoes','lfoot','rfoot'])
   flight=max(0,source_low-.035)if clip['label']=='Jog' else 0
   matrix=rig.pose.bones['pelvis'].matrix.copy();matrix.translation.z+=.003+flight-low
   rig.pose.bones['pelvis'].matrix=matrix;bpy.context.view_layer.update();pose['pelvis']['p']=list(rig.pose.bones['pelvis'].location)
  # Make endpoint pelvis correction agree exactly.
  clip['frames'][-1]['pelvis']['p']=clip['frames'][0]['pelvis']['p'][:]
 from standing_pose import add_standing_pose
 add_standing_pose(rig,body,clips)
 extra=ROOT/"source/activity-clips.json"
 if extra.exists():clips.extend(json.loads(extra.read_text()))
 return rig,body,shirt,clips,height,scene,cam
