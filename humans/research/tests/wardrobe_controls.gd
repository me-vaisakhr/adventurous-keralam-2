extends SceneTree
func _initialize()->void:call_deferred("_run")
func _run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame
 for index in range(study.caches.size()):
  for style in [0,1]:
   study.garment_style=style;study._select_clip(index);assert(bool(study.active_cache.folded)==(style==1),"Motion overrides wardrobe choice")
   study.phase=.63;study.playing=false;study._pose();study._select_garment(1-style);assert(abs(study.phase-.63)<.0001 and not study.playing,"Wardrobe switch resets pose")
   var visible=0
   for mesh in study.actor.find_children("StudyShirt*","MeshInstance3D",true,false):
    if mesh.visible:visible+=1;assert(String(mesh.name).ends_with("Folded")==bool(study.active_cache.folded),"Shirt layering disagrees with mundu")
   assert(visible==1);await process_frame
 print("WARDROBE_CONTROLS_PASS · 14 combinations; phase and layering preserved");quit()
