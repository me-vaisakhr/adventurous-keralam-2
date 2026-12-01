extends SceneTree
const Interactions=preload('res://adventure/interactions.gd')
const Boarding=preload('res://adventure/boarding_motion.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
class Fixtures extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
class RecordingPerson extends 'res://adventure/person_visual.gd':
 var body_calls=0
 var contact_calls=0
 var expected_nonarms:Dictionary={}
 var expected_brake=0.0
 var expected_key=0.0
 var loaded_arm_poses:Dictionary={}
 var loaded_errors:Dictionary={}
 var contact_arm_rotations:Dictionary={}
 var reach_arm_rotations:Dictionary={}
 func reach_hand(side:String,world_goal:Vector3,world_normal:Vector3,world_direction:Vector3,weight:float=1.0,curl:float=.55,world_pole:Vector3=Vector3.INF)->float:
  var error=super.reach_hand(side,world_goal,world_normal,world_direction,weight,curl,world_pole);var rotations:Dictionary={}
  for prefix in ['upperarm_','lowerarm_','hand_']:
   var index=rig.find_bone(prefix+side);rotations[index]=rig.get_bone_pose_rotation(index)
  reach_arm_rotations[side]=rotations;return error
 func arm(name:String)->bool:return name.begins_with('upperarm_')or name.begins_with('lowerarm_')or name.begins_with('hand_')or _finger(name)
 func record()->void:
  expected_nonarms.clear()
  for index in range(rig.get_bone_count()):
   if not arm(String(rig.get_bone_name(index))):expected_nonarms[index]=rig.get_bone_pose(index)
  expected_brake=brake_visual;expected_key=key_reach
 func pose_driver(jeep:Node3D,state:Dictionary,weight:float=1.0,hand_action:String='',hand_phase:float=0.0,release_pedals:bool=false)->void:
  body_calls+=1;super.pose_driver(jeep,state,weight,hand_action,hand_phase,release_pedals);record()
 func pose_rider(jeep:Node3D,id:String,weight:float=1.0)->void:
  body_calls+=1;super.pose_rider(jeep,id,weight);record()
 func pose_boarding(jeep:Node3D,sample:Dictionary)->void:
  body_calls+=1;super.pose_boarding(jeep,sample);record()
 func pose_contacts(sample:Dictionary)->void:
  contact_calls+=1;super.pose_contacts(sample);record()
  contact_arm_rotations.clear()
  for index in range(rig.get_bone_count()):
   if arm(String(rig.get_bone_name(index))):contact_arm_rotations[index]=rig.get_bone_pose_rotation(index)
  for contact in interaction_contacts:
   if float(contact.weight)<1.0:continue
   var side=String(contact.side);loaded_errors[side]=float(contact.error)
   for index in range(rig.get_bone_count()):
    var name=String(rig.get_bone_name(index))
    if arm(name)and name.ends_with('_'+side):loaded_arm_poses[index]=rig.get_bone_global_pose(index)
class PolicyFixture extends RefCounted:
 enum Mode { SERVICE, FOOT }
 var mode=Mode.SERVICE
 func cancel_service()->void:mode=Mode.FOOT
 func reset_on_foot()->void:mode=Mode.FOOT
class CanvasFixture extends RefCounted:
 func clear()->void:pass
class WalkerFixture extends Node3D:
 func lock(_value:bool)->void:pass
 func settle(at:Vector3,yaw:float)->void:global_position=at;rotation.y=yaw
class GameFixture extends Node3D:
 var person
 var jeep
 var walker:Node3D
 var presentation_state:Dictionary={}
 var policy=PolicyFixture.new()
 var canvas_action=CanvasFixture.new()
 var state={'doorsFitted':true,'doorRight':true,'doorLeft':true,'jeep':{'steered':0.,'accel':0.,'speed':0.},'controls':{'key':'off','brake':.6,'throttle':0.,'clutch':0.}}
 func send_message(message:Dictionary)->void:
  var flag='doorRight'if message.action=='door-right'else 'doorLeft'
  state[flag]=not bool(state[flag])
 func tell(_message:String,_duration:float=0)->void:pass
 func finish_cargo_animation()->void:pass
var failures:Array[String]=[]
var results:Array=[]
func _initialize()->void:call_deferred('run')
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func fixture(seat:String,action:String,doors:bool,history:String)->Dictionary:
 var game=GameFixture.new();root.add_child(game);game.jeep=Fixtures.new();game.add_child(game.jeep);game.jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in game.jeep.find_children('*','Node3D',true,false):game.jeep.nodes[String(node.name)]=node;game.jeep.rests[String(node.name)]=node.transform
 game.walker=WalkerFixture.new();game.add_child(game.walker);game.person=RecordingPerson.new();game.walker.add_child(game.person)
 game.state.doorsFitted=doors;game.person.request_motion(history,.01)
 for frame in range(40):game.person.tick(1.0/60)
 var director=Interactions.new(game);director.cabin_seat=seat;director.action=action;director.duration=5.5 if action=='enter'else 5.4;director.committed=true
 director.landing=game.jeep.nodes.body.to_global(Vector3(Layout.seat(seat).entry)+Vector3(0,.012,0));director.boarding_sample=Boarding.sample(seat,1);director.boarding_sample.exiting=action=='exit'
 if action=='exit':game.person.reparent(game.jeep.nodes.body,false);game.person.transform=Layout.root_transform(seat)
 return {'game':game,'director':director}
func door_pose(game,action:String,time:float)->void:
 var amount=1-smoothstep(4.68,5.15,time)if action=='enter'else smoothstep(.32,.85,time)
 for side in ['right','left']:
  var node:Node3D=game.jeep.nodes['door_'+side];var rest:Transform3D=game.jeep.rests['door_'+side]
  node.transform=Transform3D(rest.basis*Basis(Vector3.UP,amount*(1.25 if side=='right'else -1.25)),rest.origin)
func step(f:Dictionary,time:float,dt:float)->Dictionary:
 var game=f.game;var director=f.director;director.clock=time-dt
 game.person.body_calls=0;game.person.contact_calls=0;game.person.loaded_arm_poses.clear();game.person.loaded_errors.clear()
 director.tick(dt);door_pose(game,director.action,director.clock);game.person.tick(dt);director.apply_pose()
 var geometry=Surface.skin_geometry(game.person,[]);var points=PackedVector3Array();var joints=PackedVector3Array()
 for index in range(geometry.points.size()):
  if game.person.arm(String(geometry.labels[index])):points.append(geometry.points[index])
 for side in ['l','r']:
  for prefix in ['upperarm_','lowerarm_','hand_','middle_02_']:joints.append(game.person.world_point(prefix+side))
 var nonarms=true
 for index in game.person.expected_nonarms:
  if game.person.rig.get_bone_pose(index)!=game.person.expected_nonarms[index]:nonarms=false
 var state_once=game.person.body_calls==1 and game.person.brake_visual==game.person.expected_brake and game.person.key_reach==game.person.expected_key
 var contact_error=0.0;var targets=PackedVector3Array()
 if game.person.contact_calls>0:
  for contact in game.person.interaction_contacts:
   if float(contact.weight)<1.0:continue
   var actual=game.person.world_point('middle_02_'+String(contact.side)).distance_to(contact.target)
   contact_error=maxf(contact_error,absf(actual-float(game.person.loaded_errors[String(contact.side)])));targets.append(contact.target)
 var loaded_exact=true
 for index in game.person.loaded_arm_poses:
  var expected:Transform3D=game.person.loaded_arm_poses[index];var actual=game.person.rig.get_bone_global_pose(index);var name=String(game.person.rig.get_bone_name(index))
  if expected.origin.distance_to(actual.origin)>.0001:loaded_exact=false
  if name.begins_with('hand_')or game.person._finger(name):
   if maximum(PackedVector3Array([expected.basis.x,expected.basis.y,expected.basis.z]),PackedVector3Array([actual.basis.x,actual.basis.y,actual.basis.z]))>.00002:loaded_exact=false
 return {'skin':points,'joints':joints,'nonarms':nonarms,'state_once':state_once,'contact_error':contact_error,'loaded_exact':loaded_exact,'targets':targets}
func maximum(a:PackedVector3Array,b:PackedVector3Array)->float:
 var result=0.0
 for index in range(a.size()):result=maxf(result,a[index].distance_to(b[index]))
 return result
func boarding_time(progress:float)->float:
 var low=0.0;var high=1.0
 for iteration in range(40):
  var middle=(low+high)*.5
  if smoothstep(0,1,middle)<progress:low=middle
  else:high=middle
 return lerpf(1.10,4.45,(low+high)*.5)
func early_transfer(seat:String)->void:
 var f=fixture(seat,'enter',false,'Standing');var game=f.game;var previous=boarding_time(.75);var minimum=INF;var error=0.0;var expected_y=0.0;var preserved=true;var lowest_above_target=INF;var samples:Array=[]
 var support='r'if seat=='driver'else 'l'
 for progress in [.76,.78,.81,.84,.87,.90,.93,.95]:
  var time=boarding_time(progress);var current=step(f,time,time-previous);previous=time
  minimum=minf(minimum,game.person.world_point('middle_02_'+support).y);preserved=preserved and current.nonarms and current.state_once
  var support_goal_y=game.jeep.nodes.body.global_transform*game.jeep.rests.steering_wheel*Vector3(game.person.steering_grips._hand(0.0,support=='l').point)if seat=='driver'else game.person.world_point('thigh_'+support).lerp(game.person.world_point('calf_'+support),.72)+game.jeep.nodes.body.global_basis.y*.075
  lowest_above_target=minf(lowest_above_target,game.person.world_point('middle_02_'+support).y-Vector3(support_goal_y).y)
  samples.append({'progress':progress,'palm_y':game.person.world_point('middle_02_'+support).y,'target_y':Vector3(support_goal_y).y})
  if progress<.95:continue
  for side in ['l','r']:
   var goal:Vector3
   if seat=='driver':goal=game.jeep.nodes.body.global_transform*game.jeep.rests.steering_wheel*Vector3(game.person.steering_grips._hand(0.0,side=='l').point)
   else:goal=game.person.world_point('thigh_'+side).lerp(game.person.world_point('calf_'+side),.72)+game.jeep.nodes.body.global_basis.y*.075
   error=maxf(error,game.person.world_point('middle_02_'+side).distance_to(goal))
   if side==support:expected_y=goal.y
 check(error<.035 and lowest_above_target>=-.02,seat+' releases the post directly into seated hand targets without dropping through the lap (error '+str(error)+' m, min palm '+str(minimum)+' m, seated palm '+str(expected_y)+' m)')
 if lowest_above_target<-.02:print('ARM_EARLY_TRACE ',JSON.stringify(samples))
 check(preserved,seat+' early arm transfer preserves frozen body/spine and updates core target state once');f.game.free()
func seam(seat:String,action:String,doors:bool,history:String)->void:
 var f=fixture(seat,action,doors,history);var boundary=4.45 if action=='enter'else .90;var epsilon=.00001
 var before=step(f,boundary-epsilon,1.0/60);var after=step(f,boundary+epsilon,epsilon*2)
 var skin=maximum(before.skin,after.skin);var joints=maximum(before.joints,after.joints)
 var label=seat+' '+action+' doors '+str(doors)+' history '+history
 check(skin<.0002 and joints<.0002,label+' actual boundary has no arm skin/joint discontinuity (skin '+str(skin)+' m, joints '+str(joints)+' m)')
 check(after.nonarms and after.state_once,label+' handoff preserves lower body/spine and updates target state once')
 results.append({'seat':seat,'action':action,'doors':doors,'history':history,'seam_skin_m':skin,'seam_joints_m':joints});f.game.free()
func timeline(seat:String,action:String,doors:bool,dt:float,early:bool=false)->Dictionary:
 var f=fixture(seat,action,doors,'Chair'if dt>.02 else 'Standing');var boundary=4.45 if action=='enter'else .90;var first=boarding_time(.76)if early else boundary-.32;var last=boarding_time(.97)if early else boundary+.44;var time=first
 var previous:Dictionary={};var worst_skin=0.0;var worst_joint=0.0;var all_nonarms=true;var once=true;var loaded_exact=true;var contact_error=0.0;var target_motion=0.0;var previous_target=Vector3.INF;var loaded=0;var worst_at:Dictionary={}
 while time<=last:
  var current=step(f,time,dt)
  if not previous.is_empty():
   var delta=maximum(previous.skin,current.skin);worst_joint=maxf(worst_joint,maximum(previous.joints,current.joints))
   if delta>worst_skin:
    worst_skin=delta;worst_at={'clock':time,'contacts':f.game.person.interaction_contacts.duplicate(true)}
    if action=='enter'and doors:
     var side=1.0 if seat=='driver'else -1.0;var node=f.game.jeep.nodes['door_right'if side>0 else 'door_left'];var at=node.to_global(Vector3(side*.02,.52,.18));var direction=(at-f.game.person.world_point('upperarm_'+('r'if side>0 else 'l'))).normalized()
     worst_at['normal_direction_dot']=(node.global_basis.x*-side).dot(direction)
  all_nonarms=all_nonarms and current.nonarms;once=once and current.state_once;loaded_exact=loaded_exact and current.loaded_exact;contact_error=maxf(contact_error,current.contact_error)
  for target in current.targets:
   loaded+=1
   if previous_target.is_finite():target_motion+=previous_target.distance_to(target)
   previous_target=target
  previous=current;time+=dt
 var label=seat+' '+action+(' early hand transfer'if early else '')+' doors '+str(doors)+' dt '+str(dt)
 check(worst_skin<=8*dt+.015 and worst_joint<=8*dt+.015,label+' runtime arms move continuously (skin '+str(worst_skin)+' m, joints '+str(worst_joint)+' m)')
 check(all_nonarms and once,label+' keeps source lower-body/spine poses and one core-pose call per frame')
 check(not doors or(loaded>0 and target_motion>.02 and contact_error<.0001 and loaded_exact),label+' retains the exact loaded moving door contact (error change '+str(contact_error)+' m, target travel '+str(target_motion)+' m)')
 var result={'seat':seat,'action':action,'doors':doors,'dt':dt,'window':'early'if early else 'boundary','max_skin_step_m':worst_skin,'max_joint_step_m':worst_joint,'door_error_change_m':contact_error,'door_target_motion_m':target_motion,'worst_at':worst_at};results.append(result);f.game.free();return result
func seed_handoff(director)->void:
 var pose=director._arm_pose()
 director.rendered_arm_pose=pose.duplicate();director.arm_handoff_source=pose.duplicate();director.boarding_arm_source=pose.duplicate()
 director.boarding_arm_targets=director._arm_rotations()
 director.door_arm_targets=director._arm_rotations();director.door_arm_bases=director.door_arm_targets.duplicate()
 director.arm_handoff_action='enter';director.arm_handoff_seat='driver';director.arm_handoff_clock=4.5;director.arm_handoff_mode='enter-seated'
func handoff_empty(director)->bool:
 return director.rendered_arm_pose.is_empty()and director.arm_handoff_source.is_empty()and director.boarding_arm_source.is_empty()and director.boarding_arm_targets.is_empty()and director.door_arm_targets.is_empty()and director.door_arm_bases.is_empty()and director.arm_handoff_mode.is_empty()
func lifecycle()->void:
 var f=fixture('driver','enter',true,'Standing');var director=f.director
 for next in [{'action':'exit','seat':'driver','clock':4.6,'label':'a new action'},{'action':'enter','seat':'passenger','clock':4.6,'label':'a new seat'},{'action':'enter','seat':'driver','clock':.1,'label':'a restarted clock'},{'action':'bonnet','seat':'driver','clock':4.6,'label':'an unrelated service action'}]:
  seed_handoff(director);director.action=next.action;director.cabin_seat=next.seat;director.clock=next.clock;director._prepare_arm_handoff()
  check(handoff_empty(director),'arm handoff discards stale poses on '+String(next.label))
 seed_handoff(director);director.action='enter';director.cabin_seat='driver';director.reset();director.apply_pose()
 check(handoff_empty(director),'reset discards arm handoff state before the next pose')
 seed_handoff(director);director.action='door-right';f.game.policy.mode=PolicyFixture.Mode.SERVICE;director.cancel_service();director.apply_pose()
 check(handoff_empty(director),'service cancellation discards arm handoff state before the next pose');f.game.free()
func trace_door()->void:
 var f=fixture('driver','enter',true,'Standing');var previous:Dictionary={};var prior_rotations:Dictionary={};var prior_full:Dictionary={};var prior_base:Dictionary={};var rows:Array=[];var dt=1.0/120;var time=4.13
 while time<4.8:
  var current=step(f,time,dt);var director=f.director;var rotations=director._arm_rotations()
  if not previous.is_empty()and maximum(previous.skin,current.skin)>.15:
   var row={'clock':time,'step':maximum(previous.skin,current.skin),'bones':{}}
   for name in ['upperarm_r','lowerarm_r','hand_r','middle_02_r']:
    var index=f.game.person.rig.find_bone(name)
    row.bones[name]={'pose_dot':Quaternion(prior_rotations[index]).dot(rotations[index]),'base_dot':Quaternion(prior_base[index]).dot(director.door_arm_bases[index]),'full_dot':Quaternion(prior_full[index]).dot(director.door_arm_targets[index]),'base':str(director.door_arm_bases[index]),'full_before':str(prior_full[index]),'full':str(director.door_arm_targets[index]),'source_weighted':str(f.game.person.contact_arm_rotations[index]),'result':str(rotations[index])}
   rows.append(row);print('ARM_TRACE ',JSON.stringify(row))
  previous=current;prior_rotations=rotations;prior_full=director.door_arm_targets.duplicate();prior_base=director.door_arm_bases.duplicate();time+=dt
 FileAccess.open('/tmp/monsoon-arm-review-rotation-trace.json',FileAccess.WRITE).store_string(JSON.stringify(rows,' '));f.game.free()
func trace_early()->void:
 var f=fixture('passenger','enter',false,'Standing');var previous:Dictionary={};var prior_rotations:Dictionary={};var prior_targets:Dictionary={};var rows:Array=[];var dt=1.0/120;var time=boarding_time(.76)
 while time<boarding_time(.97):
  var current=step(f,time,dt);var rotations=f.director._arm_rotations();var targets=f.game.person.reach_arm_rotations
  if not previous.is_empty()and maximum(previous.skin,current.skin)>.06:
   var row={'clock':time,'progress':f.director.boarding_sample.progress,'step':maximum(previous.skin,current.skin),'bones':{}}
   for side in ['l','r']:
    for prefix in ['upperarm_','lowerarm_','hand_']:
     var name=prefix+side;var index=f.game.person.rig.find_bone(name)
     row.bones[name]={'pose_dot':Quaternion(prior_rotations[index]).dot(rotations[index]),'target_dot':Quaternion(prior_targets[side][index]).dot(targets[side][index])}
   rows.append(row);print('ARM_EARLY_ROTATION_TRACE ',JSON.stringify(row))
  previous=current;prior_rotations=rotations;prior_targets=targets.duplicate(true);time+=dt
 FileAccess.open('/tmp/monsoon-arm-review-early-rotation-trace.json',FileAccess.WRITE).store_string(JSON.stringify(rows,' '));f.game.free()
func driving_grips()->void:
 var f=fixture('driver','exit',false,'Standing');var game=f.game;f.director.action='';var maximum_goal_error=0.0;var maximum_planted_rim_error=0.0;var planted_count=0;var released_count=0;var once=true;var worst:Dictionary={};var wheel:Transform3D=game.jeep.nodes.body.global_transform*game.jeep.rests.steering_wheel
 for frame in range(181):
  game.state.jeep.steered=lerpf(-.65,.65,frame/180.0);game.person.body_calls=0;game.person.tick(1.0/60);f.director.apply_pose();game.person.request_motion('Chair',.2);game.person.pose_driver(game.jeep,game.state)
  once=once and game.person.body_calls==1
  for side in ['l','r']:
   var grip:Dictionary=game.person.grip_state[side];var palm=game.person.world_point('middle_02_'+side);var error=palm.distance_to(wheel*Vector3(grip.point))
   if error>maximum_goal_error:maximum_goal_error=error;worst={'frame':frame,'side':side,'steered':game.state.jeep.steered,'planted':grip.planted,'error_m':error,'palm':str(palm),'goal':str(wheel*Vector3(grip.point))}
   if bool(grip.planted):
    planted_count+=1;var local=wheel.affine_inverse()*palm;maximum_planted_rim_error=maxf(maximum_planted_rim_error,absf(Vector2(local.x,local.z).length()-.204))
   else:released_count+=1
 var row={'maximum_goal_error_m':maximum_goal_error,'maximum_planted_rim_error_m':maximum_planted_rim_error,'planted_samples':planted_count,'released_samples':released_count,'one_core_call':once,'worst':worst}
 print('DRIVING_GRIP_SWEEP ',JSON.stringify(row));FileAccess.open('/tmp/monsoon-arm-review-driving-grips.json',FileAccess.WRITE).store_string(JSON.stringify(row,' '));check(maximum_goal_error<.005 and maximum_planted_rim_error<.005 and once,'current seated driving flow keeps planted palms on steering across live angle sweep');f.game.free()
func early_motion(seat:String)->void:
 var coarse=timeline(seat,'enter',false,1.0/30,true);var fine=timeline(seat,'enter',false,1.0/60,true);var finest=timeline(seat,'enter',false,1.0/120,true)
 check(float(fine.max_skin_step_m)<=float(coarse.max_skin_step_m)*.75+.001 and float(finest.max_skin_step_m)<=float(fine.max_skin_step_m)*.75+.001,seat+' early transfer skin steps shrink at30/60/120Hz')
func pillar_support(seat:String)->void:
 var f=fixture(seat,'enter',false,'Standing');var game=f.game;var frame:MeshInstance3D=game.jeep.nodes.windscreen_frame;var triangles:Array=[]
 for surface in range(frame.mesh.get_surface_count()):
  var arrays=frame.mesh.surface_get_arrays(surface);var vertices:PackedVector3Array=arrays[Mesh.ARRAY_VERTEX];var indices:PackedInt32Array=arrays[Mesh.ARRAY_INDEX]
  for triangle in range(0,indices.size(),3):triangles.append([frame.to_global(vertices[indices[triangle]]),frame.to_global(vertices[indices[triangle+1]]),frame.to_global(vertices[indices[triangle+2]])])
 var maximum_error=0.0;var surface_error=0.0;var loaded=0;var once=true;var nonarms=true;var prior=boarding_time(0)-1.0/60;var worst:Dictionary={}
 for index in range(181):
  var progress=index/180.0;var time=boarding_time(progress);var dt=time-prior;prior=time;f.director.clock=time-dt;game.person.body_calls=0
  f.director.tick(dt);game.person.tick(dt);f.director.apply_pose();once=once and game.person.body_calls==1
  for bone in game.person.expected_nonarms:
   if game.person.rig.get_bone_pose(bone)!=game.person.expected_nonarms[bone]:nonarms=false
  for contact in Boarding.sample(seat,progress).hands:
   if float(contact.weight)<.9999:continue
   loaded+=1;var goal=game.jeep.nodes.body.to_global(Vector3(contact.point));var palm=game.person.world_point('middle_02_'+String(contact.side));var error=palm.distance_to(goal)
   if error>maximum_error:maximum_error=error;worst={'progress':progress,'palm':str(palm),'goal':str(goal)}
   var nearest=INF
   for triangle in triangles:nearest=minf(nearest,goal.distance_to(Surface._closest_triangle(goal,triangle[0],triangle[1],triangle[2])))
   surface_error=maxf(surface_error,nearest)
 check(loaded>0 and maximum_error<.005,seat+' keeps full-weight support palm on the pillar throughout181 director phases (error '+str(maximum_error)+' m)')
 check(not triangles.is_empty()and surface_error<.001,seat+' support target lies on actual windscreen-frame triangles (distance '+str(surface_error)+' m)')
 check(once and nonarms,seat+' pillar support preserves source body and one core pose call')
 results.append({'seat':seat,'action':'enter','doors':false,'window':'pillar','phases':181,'loaded_frames':loaded,'maximum_palm_error_m':maximum_error,'maximum_target_surface_distance_m':surface_error,'worst_at':worst});game.free()
func run()->void:
 print('ARM_CONTRACT_SOURCES ',JSON.stringify({'person':FileAccess.get_sha256('res://adventure/person_visual.gd'),'boarding':FileAccess.get_sha256('res://adventure/boarding_motion.gd'),'director':FileAccess.get_sha256('res://adventure/interactions.gd'),'grips':FileAccess.get_sha256('res://adventure/steering_grips.gd')}))
 if '--arm-trace'in OS.get_cmdline_user_args():trace_door();quit();return
 if '--arm-early-trace'in OS.get_cmdline_user_args():trace_early();quit();return
 if '--driving-grips'in OS.get_cmdline_user_args():driving_grips();quit(0 if failures.is_empty()else 1);return
 if '--pillar-support'in OS.get_cmdline_user_args():
  for seat in ['driver','passenger']:pillar_support(seat)
  FileAccess.open('/tmp/monsoon-arm-review-pillar-results.json',FileAccess.WRITE).store_string(JSON.stringify(results,' '));quit(0 if failures.is_empty()else 1);return
 if '--arm-early'in OS.get_cmdline_user_args():early_transfer('driver');early_transfer('passenger');quit(0 if failures.is_empty()else 1);return
 if '--arm-early-motion'in OS.get_cmdline_user_args():
  for seat in ['driver','passenger']:early_motion(seat)
  FileAccess.open('/tmp/monsoon-arm-review-early-motion-results.json',FileAccess.WRITE).store_string(JSON.stringify(results,' '));quit(0 if failures.is_empty()else 1);return
 lifecycle()
 for seat in ['driver','passenger']:
  pillar_support(seat)
  early_transfer(seat)
  early_motion(seat)
  for action in ['enter','exit']:
   for doors in [false,true]:
    for history in ['Standing','Chair']:seam(seat,action,doors,history)
    var fine=timeline(seat,action,doors,1.0/60);var coarse=timeline(seat,action,doors,1.0/30);var finest=timeline(seat,action,doors,1.0/120)
    check(float(fine.max_skin_step_m)<=float(coarse.max_skin_step_m)*.75+.001 and float(fine.max_joint_step_m)<=float(coarse.max_joint_step_m)*.75+.001,seat+' '+action+' doors '+str(doors)+' arm steps shrink with frame interval instead of retaining a pose jump')
    check(float(finest.max_skin_step_m)<=float(fine.max_skin_step_m)*.75+.001 and float(finest.max_joint_step_m)<=float(fine.max_joint_step_m)*.75+.001,seat+' '+action+' doors '+str(doors)+' arm steps shrink again at 120 Hz')
 FileAccess.open('/tmp/monsoon-boarding-arm-handoff-results.json',FileAccess.WRITE).store_string(JSON.stringify(results,' '))
 print('BOARDING_ARM_HANDOFF_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
