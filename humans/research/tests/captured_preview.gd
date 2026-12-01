extends SceneTree
func _initialize()->void:call_deferred("_run")
func _run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame
 study._select_clip(4)
 for style in [0,1,0]:
  study._select_garment(style);await process_frame
  assert(study.active_cache.has("capture")and study.active_cache.capture.license=="CC-BY-4.0","Must not fall back to the legacy folded garment")
  assert(study.active_cache.static_actor and study.player==null)
  assert(not study.playing and abs(study.phase-.85)<.001)
  var reference:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(study.ASSETS+String(study.active_cache.static_pose_file)))
  for name in reference.markers:
   var node=study.actor.find_child(name,true,false);assert(node!=null,"Missing source-pose marker")
   var p:Array=reference.markers[name];assert(node.global_position.distance_to(Vector3(p[0],p[1],p[2]))<.0001,"Source pose differs from rendered pose")
  for shirt_style in [0,1,2]:
   study._select_shirt(shirt_style);var count:=0
   for mesh in study.actor.find_children("StudyShirt*","MeshInstance3D",true,false):
    if mesh.visible:count+=1;assert(String(mesh.name).ends_with("Folded")==bool(style))
   assert(count==1)
 study._select_clip(0);assert(study.player!=null and study.actor_asset=="recorded-actor.glb")
 print("CAPTURED_PREVIEW_PASS · both garments, matching actors, source markers, shirt layers, normal-motion restoration");quit()
