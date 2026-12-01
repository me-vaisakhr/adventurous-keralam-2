extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var unfolding="--unfold-review"in OS.get_cmdline_user_args()
 var output="res://humans/research/review/dressing-unfold-motion"if unfolding else "res://humans/research/review/dressing-motion"
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false);study._load_clip(2 if unfolding else 1);study.playing=false
 DirAccess.make_dir_recursive_absolute(output)
 study.orbit=-.8;study.view_target=Vector3(0,.80,0);study.camera.size=2.15;study._camera()
 for frame in range(int(study.active_cache.frames)):
  study.phase=float(frame)/float(study.active_cache.frames-1);study._pose();await process_frame;await RenderingServer.frame_post_draw
  root.get_texture().get_image().save_jpg(output+"/frame-%04d.jpg"%[frame],.90)
 print("DRESSING_MOTION_REVIEW_READY");quit()
