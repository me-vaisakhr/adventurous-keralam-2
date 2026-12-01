extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false)
 var args=OS.get_cmdline_user_args();var label="Jog"if not "--clip"in args else args[args.find("--clip")+1];var selected=0
 for i in range(study.caches.size()):
  if study.caches[i].label==label:selected=i
 study._load_clip(selected)
 for fraction in [0.0,.125,.25,.375,.5,.625,.75,.875,1.0]:
  study.phase=fraction;study._pose();study.camera.size=2.15;study.view_target=Vector3(0,.85,0)
  for view in [["front",0.0],["side",PI/2],["back",PI]]:
   study.orbit=view[1];study._camera();await process_frame;await RenderingServer.frame_post_draw
   get_root().get_texture().get_image().save_png("res://humans/research/review/contacts-%s-%03d-%s.png"%[label,int(fraction*100),view[0]])
 print("GARMENT_CONTACT_REVIEW_READY ",label);quit()
