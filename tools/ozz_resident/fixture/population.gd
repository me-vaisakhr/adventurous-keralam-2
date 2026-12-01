extends SceneTree
const CLIPS := ["Walk","Idle","Turn","Carry"]
const ARCHIVES := ["res://assets/walk.ozz","res://assets/idle.ozz","res://assets/turn.ozz","res://assets/carry.ozz"]
func _initialize() -> void: call_deferred("run")
func summary(values:Array)->Dictionary:
 values.sort()
 return {"median":values[values.size()/2],"p95":values[ceili(values.size()*.95)-1],"p99":values[ceili(values.size()*.99)-1],"max":values.back()}
func rss()->int:
 var out:=[]
 if OS.execute("/bin/ps",["-o","rss=","-p",str(OS.get_process_id())],out)==0:return int(out[0])*1024
 return -1
func run()->void:
 var args:=OS.get_cmdline_user_args()
 var count:=int(args[0])
 var backend:=args[1]
 var target:=args[2]
 var camera:=Camera3D.new()
 camera.projection=Camera3D.PROJECTION_ORTHOGONAL
 camera.size=24
 root.add_child(camera)
 camera.position=Vector3(0,1,24)
 camera.current=true
 var light:=DirectionalLight3D.new()
 root.add_child(light)
 light.rotation_degrees=Vector3(-35,30,0)
 var src=load("res://assets/resident.glb")
 var initial:=rss()
 var dt:=1./30.
 var lengths:=[]
 var visible_centers:=0
 var rigs:Array[Skeleton3D]=[]
 var players:Array[AnimationPlayer]=[]
 var groups:=[]
 for i in count:
  var instance=src.instantiate()
  root.add_child(instance)
  instance.position=Vector3((i%10-4.5)*2.2,(floori(i/10.)-4.5)*2.2,0)
  var rig:Skeleton3D=instance.find_children("*","Skeleton3D",true,false)[0]
  var player:AnimationPlayer=instance.find_children("*","AnimationPlayer",true,false)[0]
  if camera.is_position_in_frustum(instance.position+Vector3.UP):visible_centers+=1
  for mesh in instance.find_children("*","MeshInstance3D",true,false):
   if str(mesh.name).begins_with("StudyShirt"):mesh.visible=str(mesh.name)=="StudyShirtRolledFolded"
  player.callback_mode_process=AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
  rigs.append(rig)
  players.append(player)
 for k in 10:await process_frame
 var rig_only_rss:=rss()
 var rig_only_static:=OS.get_static_memory_usage()
 if backend in ["ozz","sample"]:
  for c in 4:
   var group=ClassDB.instantiate("OzzResidentPlayback")
   if not group.configure("res://assets/resident.ozz",PackedStringArray([ARCHIVES[c]])):quit(1);return
   groups.append(group)
 for i in count:
  var player:=players[i]
  if lengths.is_empty():
   for label in CLIPS:lengths.append(player.get_animation(label).length)
  player.get_animation(CLIPS[i%4]).loop_mode=Animation.LOOP_LINEAR
  if backend in ["godot","frozen"]:
   player.play(CLIPS[i%4])
   player.seek(0,true)
  if backend in ["ozz","sample"] and not groups[i%4].add_actor(rigs[i]):quit(1);return
 var rid:=root.get_viewport_rid()
 RenderingServer.viewport_set_measure_render_time(rid,true)
 var costs:=[];var propagate:=[];var frame:=[];var gpu:=[];var draws:=[];var tris:=[]
 var last:=Time.get_ticks_usec()
 for n in 110:
  await process_frame
  var now:=Time.get_ticks_usec()
  var elapsed:=(n+1)*dt
  if backend in ["ozz","sample"]:
   for c in 4:groups[c].sample(0,elapsed/lengths[c],0.,backend=="ozz")
  elif backend=="godot":
   for player in players:player.advance(dt)
  var after:=Time.get_ticks_usec()
  for rig in rigs:rig.force_update_all_bone_transforms()
  var done:=Time.get_ticks_usec()
  if n>=20:
   costs.append((after-now)*.001);propagate.append((done-after)*.001);frame.append((now-last)*.001)
   gpu.append(RenderingServer.viewport_get_measured_render_time_gpu(rid))
   draws.append(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
   tris.append(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
  last=now
 var result:={"backend":backend,"actors":count,"centers_inside_frustum":visible_centers,"samples":90,"direct_animation_ms":summary(costs),"propagation_ms":summary(propagate),"wall_frame_ms":summary(frame),"viewport_gpu_ms":summary(gpu),"draw_calls":summary(draws),"primitives":summary(tris),"rig_only_rss_bytes":rig_only_rss,"rig_only_static_bytes":rig_only_static,"final_static_bytes":OS.get_static_memory_usage(),"initial_rss_bytes":initial,"final_rss_bytes":rss(),"renderer":RenderingServer.get_current_rendering_driver_name()}
 var f:=FileAccess.open(target,FileAccess.WRITE)
 f.store_string(JSON.stringify(result,"  "));f.close()
 if args.size()>3:
  await RenderingServer.frame_post_draw
  root.get_texture().get_image().save_png(args[3])
 print(result);quit()
