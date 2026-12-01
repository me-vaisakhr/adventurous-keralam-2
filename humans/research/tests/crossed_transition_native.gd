extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false);study.gestures.capture()
 var g=study.gestures;assert(g.cross_path.size()==81,"Missing staggered crossing motion")
 g.cross_phase=0.0;g.path_initialized=true
 var previous:Dictionary={};var maximum:=0.0;var legs:Dictionary={}
 for i in range(g.skeleton.get_bone_count()):
  var name=String(g.skeleton.get_bone_name(i))
  if name.begins_with("thigh_")or name.begins_with("calf_")or name.begins_with("foot_")or name=="pelvis":legs[i]=g.skeleton.get_bone_pose(i)
 for choice in [1,0]:
  g.choice=choice
  for frame in range(120):
   study._pose();g.apply(1.0/60.0)
   for i in legs:assert(g.skeleton.get_bone_pose(i).is_equal_approx(legs[i]),"Hand transition changed leg or waist pose")
   for i in g.poses.ArmsCrossed:
    var value=g.skeleton.get_bone_pose_rotation(i)
    if previous.has(i):maximum=max(maximum,previous[i].angle_to(value))
    previous[i]=value
  var expected=g.poses.ArmsCrossed if choice==1 else g.poses.Relaxed
  for i in expected:assert(g.skeleton.get_bone_pose_rotation(i).angle_to(expected[i])<.004,"Transition endpoint differs from verified pose")
 assert(maximum<.12,"Hand transition has an abrupt joint rotation")
 print("CROSSED_TRANSITION_NATIVE_PASS max radians/frame ",maximum);quit()
