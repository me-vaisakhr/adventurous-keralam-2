extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false)
 for node in study.get_children():
  if node is CanvasLayer:node.hide()
 for clip in [1,2]:
  study._load_clip(clip);study.playing=false
  var frames=[114,145,156,161,170,180,195,210,243]if clip==1 else [0,24,43,60,78,96,108]
  for frame in frames:
   study.phase=float(frame)/float(study.active_cache.frames-1);study._pose()
   for view in [["front",0.0],["oblique",-.65],["side",-PI/2]]:
    study.orbit=view[1];study.view_target=Vector3(0,.96,.05);study.camera.size=.80;study._camera();await process_frame;await RenderingServer.frame_post_draw
    root.get_texture().get_image().save_png("res://humans/research/review/tuck21-%s-%03d-%s.png"%[study.active_cache.label,frame,view[0]])
 print("DRESSING_TUCK_REVIEW_READY");quit()
