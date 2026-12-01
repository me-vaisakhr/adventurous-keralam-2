extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false);study.gestures.capture();study.gestures.choice=1;study.gestures.path_initialized=true;study.gesture_choices.select(1)
 study.view_target=Vector3(0,1.18,0);study.camera.size=1.0;study.orbit=.6;study._camera()
 for phase in [.2,.4,.6,.8,1.0]:
  study.gestures.cross_phase=phase;study._pose();study.gestures.apply(0);await process_frame;await RenderingServer.frame_post_draw
  root.get_texture().get_image().save_png("res://humans/research/review/crossed-entry-%03d.png"%int(phase*100))
 print("CROSSED_TRANSITION_VISUAL_READY");quit()
