extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false)
 assert(study.gestures!=null)
 if "--static-hands" in OS.get_cmdline_user_args():study.gestures.capture();study.gestures.cross_path.clear()
 for choice in [0,1,2]:
  study.gestures.choice=choice;study.gesture_choices.select(choice)
  for i in range(180):study._pose();study.gestures.apply(1.0/60.0)
  assert(study.gestures.poses.size()==4,"Gesture animations are missing")
  for view in [["front",0.0],["side",PI/2],["three-quarter",.6]]:
   study.orbit=view[1];study.view_target=Vector3(0,1.18,0);study.camera.size=.9;study._camera();await process_frame;await RenderingServer.frame_post_draw
   root.get_texture().get_image().save_png("res://humans/research/review/gesture-%s-%s.png"%[choice,view[0]])
 print("STANDING_GESTURE_REVIEW_READY");quit()
