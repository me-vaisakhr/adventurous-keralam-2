extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false)
 assert(study.actor_asset=="transition-actor.glb","Experimental vault actor must not enter the accepted preview")
 for label in ["Standing","Jog","Vault"]:
  for i in range(study.caches.size()):
   if study.caches[i].label==label:
    study._load_clip(i)
    assert(study.active_cache.get("validated_contacts",false)==(label!="Vault"),"Rejected cloth entered accepted preview")
 print("ACCEPTED_CONTACT_PROFILES_PASS");quit()
