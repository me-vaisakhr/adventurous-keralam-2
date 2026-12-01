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
 var animation:StringName
 for name in player.get_animation_list():
  if String(name).to_lower().contains("walk"):animation=name;break
 player.play(animation);player.pause()
 var total:=0.0;var maximum:=-100.0;var minimum:=100.0
 for frame in range(68):
  player.seek(float(frame+1)/60.0,true);skeleton.force_update_all_bone_transforms()
  var pelvis:=skeleton.get_bone_global_pose(skeleton.find_bone("pelvis")).origin
  var neck:=skeleton.get_bone_global_pose(skeleton.find_bone("neck_01")).origin
  var delta:=neck-pelvis
  var angle:=rad_to_deg(atan2(delta.z,delta.y));total+=angle;maximum=max(maximum,angle);minimum=min(minimum,angle)
 var mean:=total/68
 print("WALK_TRUNK_LEAN_DEGREES min/mean/max ",minimum," / ",mean," / ",maximum)
 if mean>4.5 or mean<0 or maximum>7:push_error("Relaxed walking retains excessive trunk lean");quit(1);return
 print("WALK_POSTURE_PASS");quit(0)
