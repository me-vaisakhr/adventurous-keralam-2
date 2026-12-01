extends SceneTree
func _initialize()->void: call_deferred("run")
func run()->void:
 var actor=load("res://assets/resident.glb").instantiate()
 root.add_child(actor)
 var rig:Skeleton3D=actor.find_children("*","Skeleton3D",true,false)[0]
 var player:AnimationPlayer=actor.find_children("*","AnimationPlayer",true,false)[0]
 player.callback_mode_process=AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
 var socket:=BoneAttachment3D.new()
 rig.add_child(socket)
 socket.bone_name="hand_r"
 var load_item:=MeshInstance3D.new()
 var parcel:=BoxMesh.new()
 parcel.size=Vector3(.24,.16,.18)
 load_item.mesh=parcel
 socket.add_child(load_item)
 load_item.position=Vector3(.01,-.08,.06)
 var item_id:=load_item.get_instance_id()
 var adapter=ClassDB.instantiate("OzzResidentPlayback")
 if not adapter.configure("res://assets/resident.ozz",PackedStringArray(["res://assets/carry.ozz"])) or not adapter.add_actor(rig):quit(1);return
 var t:=.44;var dt:=1./60.;var length:=player.get_animation("Carry").length
 player.play("Carry")
 var points:=[]
 var angular:=[]
 for ratio in [t-dt/length,t,t,t+dt/length,t+dt/length,t+2*dt/length]:
  var n:=points.size()
  if n in [2,3]:
   if not adapter.sample(0,ratio,0.,true):quit(1);return
  else:player.seek(ratio*length,true)
  rig.force_update_all_bone_transforms()
  socket.on_skeleton_update()
  points.append(load_item.global_position)
  angular.append(rig.get_bone_global_pose(rig.find_bone("head")).basis.z.normalized())
 var reference:=[]
 for ratio in [t-dt/length,t,t+dt/length,t+2*dt/length]:
  player.seek(ratio*length,true);rig.force_update_all_bone_transforms();socket.on_skeleton_update()
  reference.append(load_item.global_position)
 var out:={"item_same_instance":item_id==load_item.get_instance_id(),"same_socket":load_item.get_parent()==socket and socket.bone_name=="hand_r","handoff_prop_jump_m":[points[1].distance_to(points[2]),points[3].distance_to(points[4])],"handoff_gaze_jump_deg":[rad_to_deg(angular[1].angle_to(angular[2])),rad_to_deg(angular[3].angle_to(angular[4]))],"middle_tick_velocity_difference_mps":((points[3]-points[2])-(reference[2]-reference[1])).length()/dt,"recovered_phase_s":player.current_animation_position,"expected_phase_s":t*length+2*dt}
 var jumps:=[]
 var native_owner:=false
 var ticks_close:=0
 var ticks_far:=0
 actor.position=Vector3(0,0,3.5)
 for tick in 150:
  actor.position.z-=1.2/60.
  var ratio:=fmod(tick*dt/length,1.)
  var prior_owner:=native_owner
  if native_owner and actor.position.z<=2.2:native_owner=false
  elif not native_owner and actor.position.z>=2.6:native_owner=true
  if prior_owner:adapter.sample(0,ratio,0.,true)
  else:player.seek(ratio*length,true)
  rig.force_update_all_bone_transforms();socket.on_skeleton_update()
  var before:=load_item.global_position
  if prior_owner!=native_owner:
   if native_owner:adapter.sample(0,ratio,0.,true)
   else:player.seek(ratio*length,true)
   rig.force_update_all_bone_transforms();socket.on_skeleton_update()
   jumps.append({"tick":tick,"distance_m":actor.position.z,"to_background":native_owner,"prop_displacement_m":load_item.global_position.distance_to(before),"same_item":item_id==load_item.get_instance_id()})
  if native_owner:ticks_far+=1
  else:ticks_close+=1
 out["approach"]={"meters_per_second":1.2,"close_ticks":ticks_close,"background_ticks":ticks_far,"transfers":jumps}
 var file:=FileAccess.open(OS.get_cmdline_user_args()[0],FileAccess.WRITE);file.store_string(JSON.stringify(out,"  "));file.close()
 print(out);quit()
