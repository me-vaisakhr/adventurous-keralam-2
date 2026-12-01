extends SceneTree
func _initialize()->void:call_deferred("run")
func find_rig(node:Node)->Skeleton3D:
 if node is Skeleton3D:return node
 for child in node.get_children():
  var found=find_rig(child)
  if found:return found
 return null
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false);assert(study.caches.size()==3)
 var rig=find_rig(study.actor);var maximum:=0.0;var holds:=0;var foot_hold_count:=0
 for clip in range(3):
  study._load_clip(clip);study.playing=false;assert(study.actor_asset=="transition-actor-dressing.glb")
  assert(abs(study.player.get_animation(study.animation_name).length-(float(study.active_cache.duration)+1.0/30))<.001,"Wrong action clock")
  study.phase=0;study._pose();rig.force_update_all_bone_transforms()
  var support=rig.global_transform*rig.get_bone_global_pose(rig.find_bone("foot_l")).origin;var raised_start=rig.global_transform*rig.get_bone_global_pose(rig.find_bone("foot_r")).origin;var peak_raise:=0.0
  for frame in range(int(study.active_cache.frames)):
   study.phase=float(frame)/float(study.active_cache.frames-1);study._pose();rig.force_update_all_bone_transforms()
   if clip==1:
    var left=rig.global_transform*rig.get_bone_global_pose(rig.find_bone("foot_l")).origin;var right=rig.global_transform*rig.get_bone_global_pose(rig.find_bone("foot_r")).origin
    assert(left.distance_to(support)<.002,"Supporting foot slides or leaves the ground")
    peak_raise=max(peak_raise,right.y-raised_start.y)
    for pin in study.active_cache.foot_pins[frame]:
     var contact=Vector3(pin.contact[0],pin.contact[2],-pin.contact[1]);assert(right.distance_to(contact)<.12,"Cloth foot pin does not follow the lifted foot");foot_hold_count+=1
   for grip in study.active_cache.grips[frame]:
    var side=String(grip.hand);var elbow=rig.get_bone_global_pose(rig.find_bone("lowerarm_"+side)).origin;var wrist=rig.get_bone_global_pose(rig.find_bone("hand_"+side)).origin;var finger=rig.get_bone_global_pose(rig.find_bone("middle_01_"+side)).origin;var angle=(wrist-elbow).angle_to(finger-wrist);maximum=max(maximum,angle);holds+=1
  if clip==1:assert(peak_raise>.35,"Missing leg-assisted pickup")
  assert(not study.dressing_shirts.is_empty(),"Shirt-access controls were lost on export")
  for mesh in study.dressing_shirts:
   assert(mesh.find_blend_shape_by_name("DressingLift")>=0)
   assert(mesh.find_blend_shape_by_name("DressingTuck")>=0,"Front shirt tuck shape missing")
  assert(study.active_cache.shirt_tuck.size()==study.active_cache.frames,"Tuck/cloth clocks disagree")
 var shorts=study.actor.find_child("StudyShorts",true,false);assert(shorts!=null and shorts.mesh.get_aabb().size.x<.65,"Shorts include floating hand geometry")
 assert(maximum<1.0,"Unnatural wrist bend during a cloth hold")
 study._load_clip(0);study.phase=.5;study._select_clip(1);assert(study.selected==0 and study.dressing_pending==1,"Next action cut the current movement")
 for i in range(160):study._process(1.0/30.0)
 assert(study.selected==1,"Queued folding action did not begin")
 assert(foot_hold_count>0,"Missing physical foot/cloth contact samples")
 for pair in [[0,1.4],[2,1.5]]:
  study._load_clip(pair[0]);study.phase=0;study.playing=true;study.playback_speed=1;study._process(1.0)
  assert(abs(study.phase*float(study.active_cache.duration)-pair[1])<.001,"Default action pace did not increase")
 print("DRESSING_NATIVE_PASS foot holds ",foot_hold_count," hand holds ",holds," maximum wrist degrees ",rad_to_deg(maximum));quit()
