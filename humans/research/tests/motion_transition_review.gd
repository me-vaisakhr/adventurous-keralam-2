extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false)
 for pair in [["Floor",4],["Walk",0],["Vault",6]]:
  study._select_clip(pair[1]);var frame:=0
  while study.router.active():
   study._process(1.0/60.0)
   if frame%45==0 or not study.router.active():
    study.camera.size=2.2;var pelvis=study.router._pelvis();study.view_target=Vector3(pelvis.x,.85,pelvis.z);study.orbit=PI/2;study._camera()
    await process_frame;await RenderingServer.frame_post_draw
    get_root().get_texture().get_image().save_png("res://humans/research/review/transition-%s-%03d-side.png"%[pair[0],frame])
   frame+=1;await process_frame
 print("MOTION_TRANSITION_REVIEW_READY");quit()
