extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false);assert(study.gestures!=null)
 var rig=study.gestures.rig(study.actor);var legs:Dictionary={}
 for i in range(rig.get_bone_count()):
  var n=String(rig.get_bone_name(i))
  if n.begins_with("thigh_")or n.begins_with("calf_")or n.begins_with("foot_")or n.begins_with("ball_")or n=="pelvis":legs[i]=rig.get_bone_pose(i)
 study.gestures.choice=2;var low:Dictionary={};var high:Dictionary={};var previous:Dictionary={};var step:=0.0
 for frame in range(420):
  study._pose();study.gestures.apply(1.0/60.0)
  for i in legs:assert(rig.get_bone_pose(i).is_equal_approx(legs[i]),"Hand gesture changed the legs or cloth attachment")
  for i in range(rig.get_bone_count()):
   var n=String(rig.get_bone_name(i))
   if n.begins_with("index_")or n.begins_with("middle_")or n.begins_with("ring_")or n.begins_with("pinky_")or n.begins_with("thumb_"):
    var q=rig.get_bone_pose_rotation(i)
    if previous.has(i):step=max(step,previous[i].angle_to(q))
    previous[i]=q
    if frame==60:low[i]=q
    if frame==200:high[i]=q
 assert(low.size()==30 and high.size()==30)
 var moved:=0
 for i in low:
  if low[i].angle_to(high[i])>.1:moved+=1
 assert(moved==30,"All finger joints need useful open/close articulation")
 assert(step<.2,"Hand pose change snaps finger joints")
 print("FINGER_MOTION_NATIVE_PASS joints ",moved," max step radians ",step);quit()
