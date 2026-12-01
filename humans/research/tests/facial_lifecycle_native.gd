extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false);study.playing=false
 var before=study.face.clock
 for frame in range(60):study._process(1.0/60.0)
 assert(study.face.clock>before+.99,"Face freezes with paused body animation")
 for clip in [0,2]:
  study._load_clip(clip);study._pose();study.face.tick(.1)
  assert(is_instance_valid(study.face.body)and study.face.actor==study.actor,"Face controller lost its actor after clip change")
  assert(study.actor_asset=="transition-actor-face.glb")
 study.face.enabled=false;study.face.apply()
 for mesh in [study.face.body,study.face.eyes,study.face.brows]:
  for i in range(mesh.get_blend_shape_count()):assert(abs(mesh.get_blend_shape_value(i))<.00001,"Original-face toggle leaves a facial control active")
 print("FACIAL_LIFECYCLE_NATIVE_PASS paused, clip switches, original toggle");quit()
