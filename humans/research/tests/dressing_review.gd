extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false)
 for clip in range(study.caches.size()):
  study._load_clip(clip);study.playing=false
  var fractions=[0.0,.20,.40,.60,.70,.76,.80,1.0]
  if "--leg-review"in OS.get_cmdline_user_args()and String(study.caches[clip].label)=="Fold":fractions=[0.0,.08,.12,.16,.20,.40,.60,.70,.76,.80,1.0]
  for fraction in fractions:
   study.phase=fraction;study._pose()
   for view in [["front",0.0],["side",PI/2],["back",PI],["right",-PI/2]]:
    study.orbit=view[1];study.view_target=Vector3(0,.85,0);study.camera.size=2.15;study._camera();await process_frame;await RenderingServer.frame_post_draw
    root.get_texture().get_image().save_png("res://humans/research/review/dressing-%s%s-%03d-%s.png"%["guide-"if "--dressing-guides"in OS.get_cmdline_user_args()else "",study.caches[clip].label,int(fraction*100),view[0]])
 print("DRESSING_REVIEW_READY");quit()
