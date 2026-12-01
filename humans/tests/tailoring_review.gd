extends SceneTree
func _initialize() -> void:call_deferred('run')
func coverage(cloth:MeshInstance3D) -> int:
 var misses:=0
 var low:float=INF;var high:float=-INF
 for point in cloth.points:low=minf(low,point.y);high=maxf(high,point.y)
 for capsule in cloth.capsules:
  var center:Vector3=(capsule.start+capsule.end)*.5
  if center.y<low+.045 or center.y>high-.045:continue
  for j in range(8):
   var direction:=Vector3(cos(TAU*j/8),0,sin(TAU*j/8))
   var nearest:float=INF
   for k in range(0,cloth.indices.size(),3):
    var hit=Geometry3D.ray_intersects_triangle(center,direction,cloth.points[cloth.indices[k]],cloth.points[cloth.indices[k+1]],cloth.points[cloth.indices[k+2]])
    if hit!=null:nearest=minf(nearest,center.distance_to(hit))
   if is_inf(nearest) or nearest<float(capsule.fitted_radius)-.008:misses+=1
 return misses
func run() -> void:
 var scene=(load('res://humans/studio.tscn') as PackedScene).instantiate();root.add_child(scene)
 await create_timer(.3).timeout
 var passed:=true
 for preset in ['Ravi · shirt & mundu','Asha · set mundu']:
  scene.apply_preset(preset)
  var human=scene.character;human.paused=true
  var top_found:=false
  for mesh in human.meshes:
   if String(mesh.name).begins_with('EverydayClothes'):top_found=mesh.mesh.get_faces().size()>300
  passed=passed and top_found
  for clip in ['Idle','Walk','Jog','Talk','Interact']:
   human.set_motion(clip);human.player.advance(.3)
   for phase in [.0,.25,.5,.75]:
    human.seek_motion(human.player.current_animation_length*phase)
    human._process(0)
    for i in range(12):
     human.dynamic_cloth.step(1.0/60.0)
     if human.dynamic_drape!=null:human.dynamic_drape.step(1.0/60.0)
    var misses:int=coverage(human.dynamic_cloth)
    passed=passed and misses==0
    print('WRAP_COVERAGE ',preset,' ',clip,' phase=',phase,' uncovered_rays=',misses)
    scene.yaw=.30;scene.update_camera()
    await RenderingServer.frame_post_draw
    root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://humans/'+preset.split(' · ')[0].to_lower()+'-'+clip.to_lower()+'-'+str(roundi(phase*100))+'-tailored.png'))
    await process_frame
  # Body frame refits the shoulder joint, and returns exactly to the original preset.
  var shoulder:int=human.skeleton.find_bone('upperarm_l')
  var before:Vector3=human.skeleton.get_bone_global_rest(shoulder).origin
  var changed:Dictionary=scene.config.duplicate(true);changed.Shoulders=1.0;human.configure(changed)
  var after:Vector3=human.skeleton.get_bone_global_rest(shoulder).origin
  passed=passed and before.distance_to(after)>.001
  human.configure(scene.config)
  passed=passed and human.skeleton.get_bone_global_rest(shoulder).origin.distance_to(before)<.00001
 print('TAILORING_REVIEW passed=',passed)
 quit(0 if passed else 1)
