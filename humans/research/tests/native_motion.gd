extends SceneTree
var skeleton:Skeleton3D
var player:AnimationPlayer
func _initialize()->void:call_deferred("_run")
func _find(node:Node)->void:
 if node is Skeleton3D:skeleton=node
 if node is AnimationPlayer:player=node
 for child in node.get_children():_find(child)
func _run()->void:
 var actor=load("res://humans/research/assets/recorded-actor.glb").instantiate();root.add_child(actor);_find(actor)
 print("PLAYER_IMPORT_PATH ",actor.get_path_to(player))
 assert(skeleton!=null and player!=null,"Actor must contain a skin skeleton and player")
 var references:Array=JSON.parse_string(FileAccess.get_file_as_string("res://humans/research/assets/joint-reference.json"))
 var worst:=0.0;var tested:=0;var worst_sample:Dictionary={};var knee_steps:Dictionary={};var angular_steps:Dictionary={}
 for clip in references:
  var name:StringName
  for animation in player.get_animation_list():
   if String(animation).to_lower().contains(String(clip.label).to_lower()):name=animation;break
  assert(not name.is_empty(),"Missing recorded animation")
  player.play(name);player.pause()
  var previous:Dictionary={};var maximum_knee_step:=0.0;var previous_rotations:Dictionary={};var max_angle:=0.0;var angular_sample:Dictionary={"degrees":0.0,"bone":"","frame":0}
  for i in range(clip.frames.size()):
   player.seek(float(i+1)/60.0,true)
   skeleton.force_update_all_bone_transforms()
   for bone_index in range(skeleton.get_bone_count()):
    var rotation=skeleton.get_bone_pose_rotation(bone_index)
    if previous_rotations.has(bone_index):
     var angle=rad_to_deg(2*acos(clamp(abs(rotation.dot(previous_rotations[bone_index])),0,1)))
     if angle>max_angle:max_angle=angle;angular_sample={"bone":skeleton.get_bone_name(bone_index),"frame":i,"degrees":angle}
    previous_rotations[bone_index]=rotation
   for knee in ["calf_l","calf_r"]:
    var knee_position=skeleton.global_transform*skeleton.get_bone_global_pose(skeleton.find_bone(knee)).origin
    if previous.has(knee):maximum_knee_step=max(maximum_knee_step,knee_position.distance_to(previous[knee]))
    previous[knee]=knee_position
   for bone in clip.frames[i].joints:
    var expected:Array=clip.frames[i].joints[bone];var position=skeleton.global_transform*skeleton.get_bone_global_pose(skeleton.find_bone(bone)).origin
    var error=position.distance_to(Vector3(expected[0],expected[1],expected[2]))
    if error>worst:worst=error;worst_sample={"clip":clip.label,"frame":i,"bone":bone,"actual":position,"expected":expected,"animation":name,"length":player.get_animation(name).length}
    tested+=1
  knee_steps[clip.label]=maximum_knee_step;angular_steps[clip.label]=angular_sample
 print("KNEE_FRAME_STEPS ",knee_steps)
 print("ANGULAR_FRAME_STEPS ",angular_steps)
 print("NATIVE_MOTION_COMPARISON joints=",tested," worst_error_m=",worst," SAMPLE ",worst_sample)
 if worst>.003:push_error("Native motion differs from Blender reference");quit(1);return
 if float(knee_steps.Walk)>.06:push_error("Walking knee snaps between frames");quit(1);return
 for label in angular_steps:
  if float(angular_steps[label].degrees)>25:push_error("Joint rotation snaps between captured frames");quit(1);return
 print("NATIVE_MOTION_PASS");quit(0)
