extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false);assert(study.face!=null);study.face.bind(study.actor)
 study.view_target=Vector3(0,1.53,0);study.camera.size=.58
 for state in ["original","attentive","blink","gaze"]:
  study.face.enabled=state!="original";study.face.blink=1.0 if state=="blink"else 0.0;study.face.gaze=Vector2(.28,.10)if state=="gaze"else Vector2.ZERO;study.face.apply();study.face_toggle.set_pressed_no_signal(study.face.enabled)
  for view in [["front",0.0],["three-quarter",.45]]:
   study.orbit=view[1];study._camera();await process_frame;await RenderingServer.frame_post_draw
   root.get_texture().get_image().save_png("res://humans/research/review/face-%s-%s.png"%[state,view[0]])
 print("FACIAL_PRESENCE_REVIEW_READY");quit()
