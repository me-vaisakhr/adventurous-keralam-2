extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false)
 for i in range(study.caches.size()):
  if study.caches[i].label=="Vault":study._load_clip(i);break
 var done=int(study.active_cache.get("completed_frames",0));var total=int(study.active_cache.frames);var mode="long"if study.garment_style==0 else "folded"
 for fraction in [0.0,.125,.25,.375,.5,.625,.75,.875,1.0]:
  if fraction*float(total-1)>done-1:continue
  study.phase=fraction;study._pose();study.camera.size=2.55;study.view_target=Vector3(0,.85,0)
  for view in [["front",0.0],["side",PI/2],["back",PI]]:
   study.orbit=view[1];study._camera();await process_frame;await RenderingServer.frame_post_draw
   root.get_texture().get_image().save_png("res://humans/research/review/bound-%s-%03d-%s.png"%[mode,int(fraction*100),view[0]])
 print("VAULT_CHECKPOINT_REVIEW ",mode," completed ",done," / ",total);quit()
