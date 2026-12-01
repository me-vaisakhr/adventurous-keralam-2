extends SceneTree
var study
func skeleton(node:Node)->Skeleton3D:
 if node is Skeleton3D:return node
 for child in node.get_children():
  var found=skeleton(child)
  if found:return found
 return null
func markers()->Array:
 var rig=skeleton(study.actor);rig.force_update_all_bone_transforms();var points:Array=[]
 for name in ["pelvis","head","hand_l","hand_r","foot_l","foot_r"]:points.append(rig.global_transform*rig.get_bone_global_pose(rig.find_bone(name)).origin)
 return points
func index(label:String)->int:
 for i in range(study.caches.size()):
  if study.caches[i].label==label:return i
 return -1
func _initialize()->void:call_deferred("run")
func run()->void:
 study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false)
 assert(study.router!=null and study.actor_asset in ["transition-actor.glb","transition-actor-gestures.glb","transition-actor-contact.glb"])
 for label in ["Walk","Jog","Standing","Chair","Walk","Floor","Walk","Jump","Vault","Walk"]:
  if study.playing:
   for frame in range(23):study._process(1.0/60.0)
  var before=markers();study._select_clip(index(label));var after=markers()
  for i in range(before.size()):assert(before[i].distance_to(after[i])<.0001,"Action selection cuts the body pose")
  var steps=0;var boundary_max:=0.0
  while study.router.active():
   var previous=markers();var old_segment=study.router.segment.duplicate();study._process(1.0/60.0);var current=markers()
   if old_segment!=study.router.segment:
    for i in range(previous.size()):boundary_max=max(boundary_max,previous[i].distance_to(current[i]))
   steps+=1;assert(steps<1500,"Route did not finish");await process_frame
  assert(boundary_max<.08,"Discontinuity at transition segment boundary")
  if label in ["Jump","Vault"]:assert(study.caches[study.selected].label=="Standing","One-shot leaves an awkward recovery pose")
  else:assert(study.caches[study.selected].label==label)
  if label=="Floor":assert(study.active_cache.has("capture")and not study.playing)
  print("MOTION_ROUTE_RUNTIME_PASS ",label," steps ",steps," max boundary step ",boundary_max)
 print("MOTION_TRANSITION_RUNTIME_PASS");quit()
