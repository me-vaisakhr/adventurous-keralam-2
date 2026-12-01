extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false)
 assert(abs(study.get_node("StudioGround").position.y)<.00001 and not study.get_node("StudioStage").visible,"Travelling actions leave the raised studio platform")
 study._select_clip(6)
 for i in range(10):study._process(1.0/60.0)
 study._toggle_play();assert(study.router.paused)
 var elapsed=study.router.elapsed;var offset=study.actor.position
 for i in range(20):study._process(1.0/60.0)
 assert(study.router.elapsed==elapsed and study.actor.position==offset,"Pause changed transition pose")
 study._select_clip(0);assert(study.router.pending==0,"Action request was lost")
 study._toggle_play();assert(not study.router.paused)
 var frames:=0
 while study.router.active():
  study._process(1.0/60.0);frames+=1;assert(frames<1200);await process_frame
 assert(study.caches[study.selected].label=="Walk"and study.playing)
 var phase=study.phase;var target=study.view_target;study._select_garment(1)
 assert(abs(study.phase-phase)<.0001 and study.view_target==target)
 assert(study.actor.position.distance_to(study.cloth.position)<.0001,"Garment lost the actor's world offset")
 print("MOTION_TRANSITION_CONTROLS_PASS · pause, resume, queued requests, garment offset and camera");quit()
