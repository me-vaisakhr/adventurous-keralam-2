extends SceneTree
const Planner=preload('res://adventure/steering_grips.gd')
const Person=preload('res://adventure/person_visual.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
const RADIUS=.204
const FACE=.025
class Fixtures extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
class PurePlanner extends RefCounted:
 var planner=Planner.new()
 func sample(angle:float,_dt:float,_anchor:String='')->Dictionary:
  return {'l':planner._hand(angle,true),'r':planner._hand(angle,false)}
class RecordingPerson extends Person:
 var left_contact_poses:Dictionary={}
 func reach_hand(side:String,world_goal:Vector3,world_normal:Vector3,world_direction:Vector3,weight:float=1.0,curl:float=.55,world_pole:Vector3=Vector3.INF)->float:
  var error=super.reach_hand(side,world_goal,world_normal,world_direction,weight,curl,world_pole)
  if side=='l':
   left_contact_poses.clear()
   for index in range(rig.get_bone_count()):
    var label=String(rig.get_bone_name(index))
    if label.ends_with('_l')and(label.begins_with('upperarm_')or label.begins_with('lowerarm_')or label.begins_with('hand_')or _finger(label)):left_contact_poses[index]=rig.get_bone_global_pose(index)
  return error
var failures:Array[String]=[]
var results:Array=[]
func _initialize()->void:call_deferred('run')
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func gap(point:Vector3)->float:return Vector2(Vector2(point.x,point.z).length()-RADIUS,point.y-FACE).length()
func fixture()->Dictionary:
 var jeep=Fixtures.new();root.add_child(jeep);jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in jeep.find_children('*','Node3D',true,false):jeep.nodes[String(node.name)]=node;jeep.rests[String(node.name)]=node.transform
 var person=RecordingPerson.new();jeep.nodes.body.add_child(person);person.transform=Layout.root_transform('driver');person.request_motion('Chair',.01)
 for frame in range(30):person.tick(1.0/60)
 return {'jeep':jeep,'person':person,'state':{'jeep':{'steered':0.0,'accel':0.0,'speed':0.0},'controls':{'key':'off','brake':.6,'throttle':0.0,'clutch':0.0}}}
func pose(f:Dictionary,key:String='off',action:String='',phase:float=0.0,dt:float=1.0/60)->Dictionary:
 f.state.controls.key=key;f.person.tick(dt);f.person.pose_driver(f.jeep,f.state,1.0,action,phase)
 var wheel:Transform3D=f.jeep.nodes.body.global_transform*f.jeep.rests.steering_wheel;var palms:Dictionary={};var anchored:Dictionary={};var joints=PackedVector3Array();var rotations:Array[Quaternion]=[]
 for side in ['l','r']:
  palms[side]=f.person.world_point('middle_02_'+side);anchored[side]=gap(wheel.affine_inverse()*Vector3(palms[side]))<.001
  for prefix in ['upperarm_','lowerarm_','hand_']:
   var transform:Transform3D=f.person.rig.global_transform*f.person._bone(prefix+side);joints.append(transform.origin);rotations.append(transform.basis.orthonormalized().get_rotation_quaternion())
 var contact_exact=true
 for index in f.person.left_contact_poses:
  var expected:Transform3D=f.person.left_contact_poses[index];var actual:Transform3D=f.person.rig.get_bone_global_pose(index);var label=String(f.person.rig.get_bone_name(index))
  contact_exact=contact_exact and expected.origin.distance_to(actual.origin)<.0001
  if label.begins_with('hand_')or f.person._finger(label):
   contact_exact=contact_exact and expected.basis.x.distance_to(actual.basis.x)<.00002 and expected.basis.y.distance_to(actual.basis.y)<.00002 and expected.basis.z.distance_to(actual.basis.z)<.00002
 return {'palms':palms,'anchored':anchored,'joints':joints,'rotations':rotations,'contact_exact':contact_exact}
func joint_step(a:Dictionary,b:Dictionary)->float:
 var distance=0.0
 for index in range(a.joints.size()):distance=maxf(distance,Vector3(a.joints[index]).distance_to(b.joints[index]))
 return distance
func rotation_step(a:Dictionary,b:Dictionary)->float:
 var angle=0.0
 for index in range(a.rotations.size()):angle=maxf(angle,2*acos(clampf(absf(Quaternion(a.rotations[index]).dot(b.rotations[index])),-1,1)))
 return angle
func stationary(angle:float,dt:float)->Dictionary:
 var planner=Planner.new();var current=planner.sample(0.0,dt);var time=0.0;var value=0.0
 while value<angle:
  value=minf(angle,value+2.1*dt);current=planner.sample(value,dt)
 var before=current;var max_hold_step=0.0;var max_resume_step=0.0;var supported=true;var finite=true
 for frame in range(ceili(1.0/dt)):
  current=planner.sample(angle,dt)
  for side in ['l','r']:
   max_hold_step=maxf(max_hold_step,Vector3(current[side].point).distance_to(before[side].point));finite=finite and Vector3(current[side].point).is_finite()
  supported=supported and (gap(current.l.point)<.000001 or gap(current.r.point)<.000001);before=current
 var settled=gap(current.l.point)<.000001 and gap(current.r.point)<.000001 and float(current.l.grip)==1.0 and float(current.r.grip)==1.0
 for frame in range(ceili(.6/dt)):
  time+=dt;current=planner.sample(angle+time*1.2,dt)
  for side in ['l','r']:max_resume_step=maxf(max_resume_step,Vector3(current[side].point).distance_to(before[side].point));finite=finite and Vector3(current[side].point).is_finite()
  supported=supported and (gap(current.l.point)<.000001 or gap(current.r.point)<.000001);before=current
 var label='held turn '+str(angle)+' rad at '+str(1.0/dt)+' Hz'
 check(settled,label+' replants both palms after a stationary timeout')
 check(max_hold_step<=dt+.001 and max_resume_step<=3*dt+.002 and finite,label+' replants and resumes without a contact jump')
 check(supported,label+' keeps at least one palm on the wheel')
 var row={'angle':angle,'dt':dt,'hold_step_m':max_hold_step,'resume_step_m':max_resume_step,'settled':settled};results.append(row);return row
func auxiliary(key:String,action:String,dt:float)->Dictionary:
 var f=fixture();var before=pose(f,'off','',0.0,dt);var supported=true;var contact_exact=true;var max_step=0.0;var max_joint_step=0.0;var max_rotation_step=0.0;var left_departure=0.0;var right_gap=0.0;var turn_frames=ceili(.8/dt)
 for frame in range(turn_frames):
  f.state.jeep.steered=(1.6*(frame+1)/turn_frames)/16.0;before=pose(f,'off','',0.0,dt)
 if key=='run':
  f.state.jeep.steered=0.0
  for frame in range(ceili((1.0/3.0)/dt)):before=pose(f,'heat','',0.0,dt)
  for frame in range(turn_frames):
   f.state.jeep.steered=(1.6*(frame+1)/turn_frames)/16.0;before=pose(f,'heat','',0.0,dt)
 var wheel:Transform3D=f.jeep.nodes.body.global_transform*f.jeep.rests.steering_wheel
 for frame in range(ceili(1.0/dt)):
  var current=pose(f,key,action,.5 if not action.is_empty()else 0.0,dt)
  if '--steering-key-trace'in OS.get_cmdline_user_args()and rotation_step(current,before)>.4:
   var changes:Array=[]
   for index in range(current.rotations.size()):changes.append(2*acos(clampf(absf(Quaternion(current.rotations[index]).dot(before.rotations[index])),-1,1)))
   print('STEERING_KEY_TRACE ',JSON.stringify({'stage':'entry','frame':frame,'dt':dt,'key':f.person.key_reach,'readiness':f.person.auxiliary_hand_readiness,'joint_step':joint_step(current,before),'rotation_steps_Lupper_Llower_Lhand_Rupper_Rlower_Rhand':changes}))
  supported=supported and (current.anchored.l or current.anchored.r)
  contact_exact=contact_exact and current.contact_exact
  max_joint_step=maxf(max_joint_step,joint_step(current,before));max_rotation_step=maxf(max_rotation_step,rotation_step(current,before))
  for side in ['l','r']:max_step=maxf(max_step,Vector3(current.palms[side]).distance_to(before.palms[side]))
  left_departure=maxf(left_departure,gap(wheel.affine_inverse()*Vector3(current.palms.l)));right_gap=gap(wheel.affine_inverse()*Vector3(current.palms.r));before=current
 for frame in range(ceili(.75/dt)):
  var phase=lerpf(.5,1.0,minf(1.0,(frame+1)*dt/.35))if not action.is_empty()else 0.0
  var current=pose(f,'run'if key in ['heat','start','run']else 'off',action if (frame+1)*dt<=.35 else '',phase,dt)
  supported=supported and (current.anchored.l or current.anchored.r)
  contact_exact=contact_exact and current.contact_exact
  max_joint_step=maxf(max_joint_step,joint_step(current,before));max_rotation_step=maxf(max_rotation_step,rotation_step(current,before))
  for side in ['l','r']:max_step=maxf(max_step,Vector3(current.palms[side]).distance_to(before.palms[side]))
  before=current
 var label='actual Person '+(action if not action.is_empty()else key)+' at right-hand release angle1.6 '+str(1.0/dt)+' Hz'
 check(supported,label+' never removes both wheel contacts on entry or return')
 check(max_step<7*dt+.003,label+' has finite auxiliary entry/return speed (max '+str(max_step)+' m/frame)')
 check(right_gap<.001 and (left_departure>.03 or key=='run'),label+' retains the right anchor while the left uses its control')
 check(contact_exact,label+' preserves solved elbow/wrist/palm/finger positions within0.1mm and hand frames within2e-5')
 var row={'key':key,'action':action,'dt':dt,'supported':supported,'max_palm_step_m':max_step,'max_joint_step_m':max_joint_step,'max_rotation_step_rad':max_rotation_step,'max_left_departure_m':left_departure,'right_gap_m':right_gap};results.append(row);f.jeep.free();return row
func neutral_exact()->void:
 var actual=fixture();var legacy=fixture();legacy.person.steering_grips=PurePlanner.new();pose(actual);pose(legacy)
 var actual_pose:Array=[];var legacy_pose:Array=[]
 for index in range(actual.person.rig.get_bone_count()):actual_pose.append(actual.person.rig.get_bone_pose(index));legacy_pose.append(legacy.person.rig.get_bone_pose(index))
 var actual_skin=Surface.skin_geometry(actual.person,[]);var legacy_skin=Surface.skin_geometry(legacy.person,[])
 check(var_to_bytes(actual_pose)==var_to_bytes(legacy_pose)and actual_skin.points.to_byte_array()==legacy_skin.points.to_byte_array(),'neutral key-off keeps every canonical rig pose and skinned body vertex byte-identical to pure nine/three grips')
 var planner=Planner.new();var prior=planner.sample(1.6,1.0/60)
 for angle in [-2.4,.7,8.8]:planner._hand(angle,true);planner._hand(angle,false)
 var after=planner.sample(1.6,0.0)
 check(after.l.point==prior.l.point and after.r.point==prior.r.point and float(after.angular_velocity)==0.0,'direct _hand queries remain nonmutating')
 actual.jeep.free();legacy.jeep.free()
func neutral_after_ignition()->void:
 var actual=fixture();actual.state.jeep.steered=1.6/16.0
 for frame in range(120):pose(actual,'heat')
 actual.state.jeep.steered=0.0
 for frame in range(120):pose(actual,'run')
 var legacy=fixture();legacy.person.steering_grips=PurePlanner.new()
 for frame in range(120):pose(legacy)
 var actual_pose:Array=[];var legacy_pose:Array=[]
 for index in range(actual.person.rig.get_bone_count()):actual_pose.append(actual.person.rig.get_bone_pose(index));legacy_pose.append(legacy.person.rig.get_bone_pose(index))
 check(var_to_bytes(actual_pose)==var_to_bytes(legacy_pose)and Surface.skin_geometry(actual.person,[]).points.to_byte_array()==Surface.skin_geometry(legacy.person,[]).points.to_byte_array(),'key-off neutral returns to the byte-exact canonical rig and skin after ignition roll settles')
 check(not bool(actual.person.get('ignition_forearm_active')),'ignition forearm state clears after returning exactly to canonical roll');actual.jeep.free();legacy.jeep.free()
func auxiliary_handover()->void:
 var planner=Planner.new();planner.sample(1.2,1.0/60)
 var retained=true
 for frame in range(30):
  var current=planner.sample(1.2+frame*.04,1.0/60,'r')
  retained=retained and gap(current.r.point)<.000001
 check(retained,'a requested right hand already on the rim remains anchored through its next moving release arc')
 var f=fixture();f.state.jeep.steered=1.6/16.0
 for frame in range(60):pose(f,'off','gear',.5)
 f.state.jeep.steered+=.02/16.0;pose(f,'off','',0.0,.04)
 f.state.jeep.steered+=.002/16.0;var current=pose(f,'off','transfer',.5,.004)
 check(current.anchored.l or current.anchored.r,'a fast auxiliary request during a variable-frame handover cannot reuse left readiness after releasing the right anchor');f.jeep.free()
func run()->void:
 if '--steering-key-trace'in OS.get_cmdline_user_args():auxiliary('heat','',1.0/120);quit(0 if failures.is_empty()else 1);return
 neutral_exact()
 neutral_after_ignition()
 auxiliary_handover()
 for angle in [.7,1.6]:
  var coarse=stationary(angle,1.0/30);var fine=stationary(angle,1.0/60);var finest=stationary(angle,1.0/120)
  check(float(fine.hold_step_m)<=float(coarse.hold_step_m)*.75+.0001 and float(finest.hold_step_m)<=float(fine.hold_step_m)*.75+.0001,'stationary '+str(angle)+' hand steps converge at30/60/120Hz')
 for item in [['heat',''],['start',''],['run',''],['off','gear'],['off','transfer'],['off','handbrake']]:
  var coarse=auxiliary(item[0],item[1],1.0/30);var fine=auxiliary(item[0],item[1],1.0/60);var finest=auxiliary(item[0],item[1],1.0/120)
  check(float(fine.max_palm_step_m)<=float(coarse.max_palm_step_m)*.75+.001 and float(finest.max_palm_step_m)<=float(fine.max_palm_step_m)*.75+.001,str(item)+' auxiliary steps converge at30/60/120Hz')
  check(float(fine.max_joint_step_m)<=float(coarse.max_joint_step_m)*.75+.001 and float(finest.max_joint_step_m)<=float(fine.max_joint_step_m)*.75+.001,str(item)+' upperarm/elbow/wrist joint steps converge at30/60/120Hz')
  check(float(fine.max_rotation_step_rad)<=float(coarse.max_rotation_step_rad)*.75+.01 and float(finest.max_rotation_step_rad)<=float(fine.max_rotation_step_rad)*.75+.01,str(item)+' upperarm/forearm/hand rotations converge at30/60/120Hz')
 FileAccess.open('/tmp/monsoon-steering-anchor-results.json',FileAccess.WRITE).store_string(JSON.stringify(results,' '));print('STEERING_ANCHOR_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
