extends SceneTree
func _initialize()->void:call_deferred("_run")
func _run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame
 study._select_clip(4)
 assert(bool(study.active_cache.get("static_drape",false)),"Expected isolated static candidate")
 assert(not study.playing and abs(study.phase-.85)<.001 and not study.timeline.editable)
 study._select_garment(1);study.phase=.63;study.playing=false;study._select_garment(0)
 assert(abs(study.phase-.85)<.001 and not study.playing,"Static drape must lock its matching body pose after a garment switch")
 print("STATIC_DRAPE_CONTROLS_PASS");quit()
