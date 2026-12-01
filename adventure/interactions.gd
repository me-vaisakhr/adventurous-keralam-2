extends RefCounted
const World=preload('res://scripts/test_world.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
const Boarding=preload('res://adventure/boarding_motion.gd')
const Service=preload('res://adventure/service_motion.gd')
var game
var action=''
var clock=0.0
var duration=2.0
var committed=false
var start_transform=Transform3D.IDENTITY
var approach_transform=Transform3D.IDENTITY
var landing=Vector3.ZERO
var entry_feet:Dictionary={}
var entry_hands:Dictionary={}
var selected=0
var nearby_cache:Array=[]
var exit_standing=false
var close_requested=false
var cargo_unloading=false
var service_opening=true
var service_profile:Dictionary={}
var service_started=false
var approach_clock=0.0
var service_part_start=0.0
var boarding_sample:Dictionary={}
var cabin_seat="driver"
var service_side=1.0
var follow_blocked=0.0
var follow_best_gap:=INF
const ARM_HANDOFF_SECONDS=.32
var rendered_arm_pose:Dictionary={}
var arm_handoff_source:Dictionary={}
var boarding_arm_source:Dictionary={}
var boarding_arm_targets:Dictionary={}
var arm_handoff_mode=''
var arm_handoff_action=''
var arm_handoff_seat=''
var arm_handoff_clock=-1.0
var door_arm_targets:Dictionary={}
var door_arm_bases:Dictionary={}

func _init(owner)->void:game=owner
func _flat(local:Vector3)->Vector3:
 var p:Vector3=game.jeep.nodes.body.to_global(local);p.y=World.height_at(p.x,p.z)+.012;return p
func stance(id:String)->Vector3:
 var seat_id=Layout.action_seat(id)
 if not seat_id.is_empty():return _flat(Layout.seat(seat_id).entry)
 var side=1.0 if game.jeep.to_local(game.walker.global_position).x>=0 else -1.0
 match id:
  'enter','door-right':return _flat(Vector3(1.23,0,.24))
  'door-left':return _flat(Vector3(-1.23,0,.24))
  'bonnet','engine-view':return _flat(Vector3(side*1.03,0,-1.04))
  'battery':return _flat(Vector3(1.03,0,-.62))
  'tailgate':
   var node:Node3D=game.jeep.nodes.tailgate;var point=node.to_global(Vector3(1.01,.30,.04))+node.global_basis.z*.35;point.y=World.height_at(point.x,point.z)+.012;return point
  'rear-curtain':return _flat(Vector3(0,0,2.16))
  'job':return _flat(Vector3(.20,0,2.20))
  'curtains','top':return _flat(Vector3(side*1.18,0,1.20))
  'fuel-cap','refill':return _flat(Vector3(-1.18,0,1.43))
  'hubs':return _flat(Vector3(side*1.15,0,-1.15))
  'vent-left':return _flat(Vector3(-1.08,0,-.32))
  'vent-right':return _flat(Vector3(1.08,0,-.32))
  'windscreen':return _flat(Vector3(side*1.20,0,-.32))
  _:return _flat(Vector3(side*1.22,0,.88))
func distance_to(id:String)->float:return game.walker.global_position.distance_to(stance(id))
func target(id:String)->Vector3:
 if not Layout.action_seat(id).is_empty():return target(Layout.seat(Layout.action_seat(id)).door)
 var body:Node3D=game.jeep.nodes.body
 var side=1.0 if game.jeep.to_local(game.walker.global_position).x>=0 else -1.0
 match id:
  'enter','door-right':return game.jeep.nodes.door_right.to_global(Vector3(.02,.52,.61))
  'door-left':return game.jeep.nodes.door_left.to_global(Vector3(-.02,.52,.61))
  'bonnet','engine-view':return game.jeep.nodes.bonnet.to_global(Vector3(side*.5788,-.315,-.5458))
  'tailgate':return game.jeep.nodes.tailgate.to_global(Vector3(1.01,.30,.04))
  'fuel-cap','refill':return game.jeep.nodes.fuel_cap.global_position
  'battery':return game.jeep.nodes.battery_positive.global_position
  'vent-left','vent-right':return game.jeep.nodes['cowl_vent_left'if id=='vent-left'else 'cowl_vent_right'].global_position
  'hubs':return game.jeep.nodes['hub_right'if side>0 else 'hub_left'].global_position
  'rear-curtain':return body.to_global(Vector3(0,1.55,1.79))
  'curtains','top':return body.to_global(Vector3(side*.755,1.45,1.20))
  'job':return body.to_global(Vector3(.28,1.10,1.65))
  _:return body.to_global(Vector3(side*.65,1.15,-.22))

func _row(id:String,label:String,enabled:bool=true,reason:String='')->Dictionary:return {'id':id,'label':label,'enabled':enabled,'reason':reason}
func actions()->Array:
 if game.state.is_empty():return []
 var state:Dictionary=game.state;var rows:Array=[];var stopped=absf(float(state.jeep.speed))<=.2
 if game.policy.mode==game.policy.Mode.RIDING:return [_row('exit','Step out · '+Layout.seat(game.policy.seat_id).label,stopped,'Stop before stepping out.')]
 if game.policy.mode==game.policy.Mode.DRIVING:
  rows=[_row('exit','Step out of the jeep',stopped,'Stop before stepping out.'),_row('start-stop','Stop diesel'if state.jeep.engine=='running'else 'Start diesel'),_row('parking','Release parking brake'if game.handbrake else 'Apply parking brake'),_row('drive-auto','Automatic gearbox'),_row('drive-manual','Manual gearbox'),_row('range-drive','Select drive'),_row('range-neutral','Select neutral'),_row('range-reverse','Select reverse',stopped,'Stop before reversing.'),_row('transfer','Transfer case · '+state.jeep.transfer,stopped,'Stop before changing transfer range.'),_row('lights','Headlights'),_row('wiper','Wipers'),_row('indicator-left','Left indicator'),_row('indicator-right','Right indicator'),_row('vent-left','Left cowl vent'),_row('vent-right','Right cowl vent')]
  if state.jeep.engine!='running':
   rows[1].enabled=stopped and state.jeep.engine!='seized';rows[1].reason='Recover and repair the seized engine first.'if state.jeep.engine=='seized'else 'Stop before using assisted starting.'
  return rows
 if not game.policy.is_on_foot():return []
 var labels={
  'enter-passenger':'Sit in front passenger seat','enter-rear-left':'Sit on rear left bench','enter-rear-right':'Sit on rear right bench','enter':'Drive the jeep','door-right':'Close driver door'if state.doorRight else 'Open driver door','door-left':'Close passenger door'if state.doorLeft else 'Open passenger door',
  'bonnet':'Close bonnet'if state.bonnet else 'Open bonnet','tailgate':'Close tailgate'if state.tailgate else 'Open tailgate','fuel-cap':'Secure fuel cap'if state.fuelCap else 'Open fuel cap',
  'battery':'Disconnect battery'if state.batteryConnected else 'Reconnect battery','rear-curtain':'Lower rear padutha'if state.rearCurtainRolled else 'Roll rear padutha',
  'curtains':'Raise/lower side padutha','top':'Change canvas roof setup','doors-fit':'Remove soft doors'if state.doorsFitted else 'Fit soft doors','hubs':'Free front hubs'if state.jeep.hubs=='locked'else 'Lock front hubs',
  'windscreen':'Raise windscreen'if state.jeep.windscreen=='folded'else 'Fold windscreen','refill':'Add 5 litres at workshop','paint':'Change body paint','job':'Unload tea sack'if state.job=='loaded'else 'Load tea sack',
  'vent-left':'Left cowl vent','vent-right':'Right cowl vent'
 }
 for id in labels:
  var distance=distance_to(id)
  if distance>1.9:continue
  var enabled=stopped;var reason=''if stopped else 'Wait for the jeep to stop.'
  if id in ['enter-rear-left','enter-rear-right']and state.job=='loaded':enabled=false;reason='Unload the tea sack to clear the rear footwell.'
  if id in ['enter-rear-left','enter-rear-right']and not state.tailgate:enabled=false;reason='Open the tailgate before climbing into the back.'
  if id in ['enter-rear-left','enter-rear-right']and state.jeep.top in ['full','curtains-up']and not state.rearCurtainRolled:enabled=false;reason='Roll up the rear padutha before climbing into the back.'
  if id=='battery'and(not state.bonnet or state.jeep.engine!='stopped'):enabled=false;reason='Open bonnet and stop the engine first.'
  if id=='refill'and(not state.fuelCap or state.jeep.engine!='stopped' or Vector2(state.jeep.x,state.jeep.z).length()>12):enabled=false;reason='At workshop: stop engine and open fuel cap.'
  if id=='job':
   var depot=Vector2(state.jeep.x+25,state.jeep.z).length()<7;var shed=Vector3(state.jeep.x,0.,state.jeep.z).distance_to(game.tea_delivery_position())<7.
   if not((depot and state.job=='available')or(shed and state.job=='loaded')):continue
   if not state.tailgate:enabled=false;reason='Open the tailgate first.'
   elif state.jeep.top in ['full','curtains-up'] and not state.rearCurtainRolled:enabled=false;reason='Roll the fitted rear padutha first.'
  if id in ['top','curtains','rear-curtain']and state.jeep.windscreen=='folded':enabled=false;reason='Raise the windscreen first.'
  if id in ['bonnet','engine-view']and state.jeep.windscreen=='folded':enabled=false;reason='Raise the folded windscreen before lifting the bonnet.'
  if id=='rear-curtain'and state.jeep.top not in ['full','curtains-up']:enabled=false;reason='Fit the canvas roof before handling rear padutha.'
  if id=='windscreen'and state.jeep.windscreen=='up'and(state.jeep.top!='off' or state.bonnet):enabled=false;reason='Remove roof and close bonnet before folding.'
  if id=='windscreen'and state.jeep.windscreen=='up'and state.doorsFitted and(not state.doorLeft or not state.doorRight):enabled=false;reason='Open both soft doors before folding the windscreen.'
  var row=_row(id,labels[id],enabled,reason);row.distance=distance;rows.append(row)
 rows.sort_custom(func(a,b):
  var a_rank=_action_rank(a);var b_rank=_action_rank(b)
  return String(a.id)<String(b.id)if a_rank==b_rank else a_rank<b_rank)
 return rows

func _action_rank(row:Dictionary)->float:
 return float(row.distance)+(0.0 if row.enabled else .4)-(.2 if row.enabled and not Layout.action_seat(row.id).is_empty()else 0.0)

func cycle()->void:
 var list=actions()
 if not list.is_empty():selected=(selected+1)%list.size()
func current()->Dictionary:
 var list=actions()
 if list.is_empty():selected=0;return {}
 selected=mini(selected,list.size()-1)
 return list[selected]

func request(id:String)->bool:
 if not game.connected:game.tell('Wait for the jeep simulation to connect.');return false
 var seat_id=Layout.action_seat(id)
 if not seat_id.is_empty():return _enter(id,seat_id)
 if id=='exit':return _exit()
 var row:Dictionary={}
 for candidate in actions():
  if candidate.id==id:row=candidate;break
 if row.is_empty():game.tell('Move close to that part of the jeep.');return false
 if not row.enabled:game.tell(row.reason);return false
 var result=game.policy.request_service(distance_to(id),float(game.state.jeep.speed))
 if not result.ok:game.tell(result.reason);return false
 action=id;clock=0;committed=false;service_started=false;approach_clock=0
 service_opening=_opening(id);service_profile=Service.profile(id,service_opening);duration=service_profile.duration
 cargo_unloading=id=='job'and game.state.job=='loaded'
 service_part_start=_part_amount(id);service_side=1.0 if game.jeep.to_local(game.walker.global_position).x>=0 else -1.0;follow_blocked=0.0;follow_best_gap=INF
 game.walker.lock(false);game.tell('Unloading tea · Space to skip the close-up' if cargo_unloading and preload('res://scripts/terrain_chunks.gd').enabled else row.label+'…',duration+2);return true

func _opening(id:String)->bool:
 match id:
  'bonnet':return not game.state.bonnet
  'tailgate':return not game.state.tailgate
  'door-left':return not game.state.doorLeft
  'door-right':return not game.state.doorRight
  'fuel-cap':return not game.state.fuelCap
  'rear-curtain':return not game.state.rearCurtainRolled
  'curtains','top':return game.state.jeep.top=='full'
  'battery':return game.state.batteryConnected
  _:return true
func _part_amount(id:String)->float:
 match id:
  'bonnet':return game.jeep.bonnet
  'tailgate':return game.jeep.gate
  'door-left':return game.jeep.door_angles.left
  'door-right':return game.jeep.door_angles.right
  'fuel-cap':return game.jeep.fuel_cap_open
  _:return 0
func _toggle_part(id:String,open:bool)->void:
 if id.begins_with('door-')and not game.state.doorsFitted:return
 var flag={'door-left':'doorLeft','door-right':'doorRight','tailgate':'tailgate'}.get(id,'')
 if not flag.is_empty()and bool(game.state.get(flag,false))!=open:game.send_message({'type':'action','action':id})

func _enter(id:String,seat_id:String)->bool:
 if seat_id.begins_with('rear-')and game.state.job=='loaded':game.tell('Unload the tea sack to clear the rear footwell.');return false
 if seat_id.begins_with('rear-')and not game.state.tailgate:game.tell('Open the tailgate before climbing into the back.');return false
 if seat_id.begins_with('rear-')and game.state.jeep.top in ['full','curtains-up']and not game.state.rearCurtainRolled:game.tell('Roll the rear padutha before climbing into the back.');return false
 if not _approach_clear(stance(id)):game.tell('The path to the doorway is blocked. Walk around the obstruction first.');return false
 if not _route_clear(seat_id,stance(id)):game.tell('The boarding route is blocked. Park with a clear doorway.');return false
 var result=game.policy.request_enter(distance_to(id),float(game.state.jeep.speed),seat_id)
 if not result.ok:game.tell(result.reason);return false
 cabin_seat=seat_id;action='enter';clock=0;committed=false;close_requested=false;duration=5.25 if seat_id.begins_with('rear-')else 5.5
 start_transform=game.person.global_transform;var seat=Layout.seat(seat_id)
 approach_transform=Transform3D(game.jeep.nodes.body.global_basis*Basis(Vector3.UP,PI if seat.rear else -float(seat.side)*PI/2),stance(id))
 game.walker.lock(true);game.walker.set_collision(false);game.person.request_motion('Standing',.20)
 game.handbrake=true;game.gear='N';game.throttle_ask=0;game.steer_ask=0;game.held_keys.clear();game.person.key_reach=0
 game.tell('Boarding · '+seat.label,duration);return true

func clear_exit()->Dictionary:
 var seat=Layout.seat(game.policy.seat_id);var spots:Array=[]
 if seat.rear:spots=[Vector3(float(seat.side)*.24,0,2.32),Vector3(0,0,2.50),Vector3(float(seat.side)*.45,0,2.55)]
 else:
  var s=float(seat.side);spots=[Vector3(s*1.48,0,.18),Vector3(s*1.60,0,.56),Vector3(s*1.55,0,-.10)]
 for local in spots:
  var at=_flat(local);var query=PhysicsShapeQueryParameters3D.new();query.shape=game.walker.capsule.shape;query.transform=Transform3D(Basis.IDENTITY,at+Vector3(0,.86,0));query.collision_mask=3
  query.exclude=[game.walker.get_rid(),game.world_extension.terrain_body.get_rid()]
  if game.get_world_3d().direct_space_state.intersect_shape(query,1).is_empty()and _route_clear(game.policy.seat_id,at):return {'position':at}
 return {}
func _exit()->bool:
 if game.policy.seat_id.begins_with('rear-')and not game.state.tailgate:game.tell('The rear exit is closed. Open the tailgate before using the rear bench.');return false
 var spot=clear_exit();var result=game.policy.request_exit(float(game.state.jeep.speed),not spot.is_empty())
 if not result.ok:game.tell(result.reason);return false
 cabin_seat=game.policy.seat_id;landing=spot.position;action='exit';clock=0;committed=false;close_requested=false;duration=5.0 if cabin_seat.begins_with('rear-')else 5.4;exit_standing=false
 start_transform=game.person.global_transform;var seat=Layout.seat(cabin_seat)
 approach_transform=Transform3D(game.jeep.nodes.body.global_basis*Basis(Vector3.UP,PI if seat.rear else -float(seat.side)*PI/2),landing)
 game.handbrake=true;game.gear='N';game.auto_start=false;game.throttle_ask=0;game.steer_ask=0;game.held_keys.clear();game.person.key_reach=0
 game.tell('Parking brake applied · stepping out',duration);return true

func _seat_transform()->Transform3D:return game.jeep.nodes.body.global_transform*Layout.root_transform(cabin_seat)
func _board_pose(progress:float,exiting:bool=false)->void:
 boarding_sample=Boarding.sample(cabin_seat,progress)
 boarding_sample.exiting=exiting
 if exiting and progress<.18:
  var difference=game.jeep.nodes.body.to_local(landing)-Vector3(Layout.seat(cabin_seat).entry)
  difference.y=0;difference*=1-smoothstep(0,.18,progress)
  boarding_sample=Boarding.translate_sample(boarding_sample,difference)
 game.person.global_transform=game.jeep.nodes.body.global_transform*Transform3D(Basis(Vector3.UP,float(boarding_sample.yaw)),Vector3(boarding_sample.hip)-Vector3(0,.975,0))
 game.person.request_motion('Chair'if float(boarding_sample.sit)>.15 else 'Standing',.65)

func tick(dt:float)->void:
 if action.is_empty():return
 if action not in ['enter','exit']and not service_started:
  approach_clock+=dt
  var goal=stance(action);var delta=goal-game.walker.global_position;delta.y=0
  if delta.length()>.14:
   if approach_clock>5:game.tell('Move closer to that side of the jeep.');cancel_service();return
   var f=Vector3(sin(game.camera_rig.yaw),0,cos(game.camera_rig.yaw));var r=Vector3(cos(game.camera_rig.yaw),0,-sin(game.camera_rig.yaw))
   game.walker.set_controls(Vector2(delta.normalized().dot(r),delta.normalized().dot(f)),game.camera_rig.yaw,false);return
  service_started=true;game.walker.lock(true);game.person.request_motion('Standing',.25)
 clock+=dt
 var seat=Layout.seat(cabin_seat)
 if action=='enter':
  if clock<.38:game.person.global_transform=start_transform.interpolate_with(approach_transform,smoothstep(0,.38,clock))
  elif clock<1.10:
   game.person.global_transform=approach_transform
   if clock>.58 and not committed:
    if not seat.rear:_toggle_part(seat.door,true)
    committed=true
  elif clock<duration-1.05:_board_pose(smoothstep(1.10,duration-1.05,clock))
  else:
   if game.person.get_parent()!=game.jeep.nodes.body:game.person.reparent(game.jeep.nodes.body,true)
   game.person.global_transform=_seat_transform();game.person.request_motion('Chair',.25)
   if clock>duration-.82 and not close_requested:
    if not seat.rear:_toggle_part(seat.door,false)
    close_requested=true
  if clock>=duration:
   game.policy.complete_transition();action='';selected=0;game.tell('I · start diesel    Space · release brake    W · drive'if cabin_seat=='driver'else 'Seated · '+seat.label+'    E · step out    V · camera',6)
 elif action=='exit':
  if clock>.32 and not committed:
   if not seat.rear:_toggle_part(seat.door,true)
   committed=true
  if clock>.90 and clock<duration-.85:_board_pose(1-smoothstep(.90,duration-.85,clock),true)
  elif clock>=duration-.85:
   if game.person.get_parent()!=game.walker:
    game.walker.global_position=landing;game.walker.rotation.y=approach_transform.basis.get_euler().y;game.person.reparent(game.walker,false);game.person.transform=Transform3D.IDENTITY;game.person.request_motion('Standing',.20)
   if clock>duration-.72 and not close_requested:
    if not seat.rear:_toggle_part(seat.door,false)
    close_requested=true
  if clock>=duration:
   game.policy.complete_transition();action='';game.walker.settle(landing,game.walker.rotation.y);selected=0
 else:
  if action not in ['tailgate','door-left','door-right']:game.walker.turn_toward(target(action),dt)
  if clock>=float(service_profile.commit)and not committed:game.send_message({'type':'action','action':action});committed=true
  _part_choreography()
  if action in ['tailgate','door-left','door-right']:_follow_part(dt)
  if action=='job':game.animate_cargo(smoothstep(.5,duration-.35,clock),cargo_unloading)
  if clock>=duration:cancel_service()

func _part_choreography()->void:
 if action in ['rear-curtain','curtains']:
  var rolling=smoothstep(.27,.73,clock/duration);game.canvas_action.apply(action,rolling if service_opening else 1-rolling,game.state.wet)
 var amount=lerpf(service_part_start,1.0 if service_opening else 0.0,smoothstep(float(service_profile.commit),duration*.86,clock))
 match action:
  'bonnet':game.jeep.bonnet=amount;game.jeep.pose('bonnet',Vector3.RIGHT,amount*1.1)
  'tailgate':game.jeep.gate=amount;game.jeep.pose('tailgate',Vector3.UP,amount*-1.7)
  'door-left','door-right':
   var side='left'if action=='door-left'else 'right';game.jeep.door_angles[side]=amount;game.jeep.pose('door_'+side,Vector3.UP,amount*(-1.25 if side=='left'else 1.25))
  'fuel-cap':
   var rest:Transform3D=game.jeep.rests.fuel_cap;game.jeep.fuel_cap_open=amount;game.jeep.nodes.fuel_cap.transform=Transform3D(rest.basis*Basis(Vector3.RIGHT,-amount*1.2),rest.origin+Vector3(-.045,-.03,0)*amount)

func _handle_pose(part:String,weight:float,closing:bool=false,inside:bool=false)->Dictionary:
 var seat=Layout.seat(cabin_seat);var side=float(seat.side);var at=target(part);var body:Node3D=game.jeep.nodes.body
 if seat.rear or weight<.001 or(part.begins_with('door-')and not game.state.doorsFitted):return {}
 var hand='r'if side>0 else 'l'
 var normal=body.global_basis.z;var direction=body.global_basis.y
 if inside and closing:
  var node:Node3D=game.jeep.nodes['door_right'if side>0 else 'door_left']
  # The seated occupant pulls the near inner window rail, never the outer
  # latch at the far end of the fully swung door.
  at=node.to_global(Vector3(side*.02,.52,.18))
  normal=node.global_basis.x*-side
  direction=(at-game.person.world_point('upperarm_'+hand)).normalized()
 var sample={'lean':.18*weight if inside and closing else .06*weight,'roll':-side*.32*weight if inside and closing else 0.0,'hands':[Service.contact(hand,at,normal,direction,weight,.67)]}
 game.person.pose_contacts(sample)
 return sample

func _prepare_arm_handoff()->bool:
 var active=action in ['enter','exit']and cabin_seat in ['driver','passenger']
 if not active or action!=arm_handoff_action or cabin_seat!=arm_handoff_seat or clock<arm_handoff_clock:
  rendered_arm_pose.clear();arm_handoff_source.clear();boarding_arm_source.clear();boarding_arm_targets.clear();door_arm_targets.clear();door_arm_bases.clear();arm_handoff_mode=''
 arm_handoff_action=action;arm_handoff_seat=cabin_seat
 return active

func _arm_pose()->Dictionary:
 var result:Dictionary={};var person=game.person
 for index in range(person.rig.get_bone_count()):
  var name=String(person.rig.get_bone_name(index))
  if name.begins_with('upperarm_')or name.begins_with('lowerarm_')or name.begins_with('hand_')or person._finger(name):result[index]=person.rig.get_bone_pose(index)
 return result

func _blend_arm_pose(source:Dictionary,amount:float)->void:
 if source.is_empty()or amount>=1:return
 var rig:Skeleton3D=game.person.rig
 for index in source:rig.set_bone_pose(index,Transform3D(source[index]).interpolate_with(rig.get_bone_pose(index),amount))
 rig.force_update_all_bone_transforms()

func _arm_rotations()->Dictionary:
 var result:Dictionary={}
 for index in _arm_pose():result[index]=game.person.rig.get_bone_pose_rotation(index)
 return result

func _continuous_door_arm(before:Dictionary,sample:Dictionary)->void:
 if sample.is_empty():
  door_arm_targets.clear();door_arm_bases.clear();return
 var person=game.person;var rig:Skeleton3D=person.rig
 for contact in sample.hands:
  var side=String(contact.side);var weight=float(contact.weight);var bases:Dictionary={}
  for index in before:
   if not String(rig.get_bone_name(index)).ends_with('_'+side):continue
   var base:Quaternion=before[index]
   if door_arm_bases.has(index)and Quaternion(door_arm_bases[index]).dot(base)<0:base=-base
   bases[index]=base;rig.set_bone_pose_rotation(index,door_arm_targets.get(index,base))
  rig.force_update_all_bone_transforms()
  # Transport the full contact from its preceding pose. Re-solving from
  # the wheel every frame wraps the source forearm pronation at PI and
  # flips its clamp. The exact contact frame stays fixed while its arm
  # follows continuously; the core body and control state are not posed.
  var direction:Vector3=contact.direction;var normal:Vector3=contact.normal
  normal=normal.rotated(direction.normalized(),float(contact.get('twist',0)))
  person.reach_hand(side,contact.point,normal,direction,1.0,float(contact.curl))
  for index in bases:
   var base:Quaternion=bases[index];var full=rig.get_bone_pose_rotation(index)
   if door_arm_targets.has(index)and Quaternion(door_arm_targets[index]).dot(full)<0:full=-full
   elif not door_arm_targets.has(index)and base.dot(full)<0:full=-full
   door_arm_bases[index]=base;door_arm_targets[index]=full
   rig.set_bone_pose_rotation(index,base.slerpni(full,weight)if weight<1 else full)
  rig.force_update_all_bone_transforms()
  for rendered in person.interaction_contacts:
   if String(rendered.side)==side:rendered.error=person.world_point('middle_02_'+side).distance_to(rendered.target)

func _blend_arm_handoff(mode:String,boundary:float)->void:
 if mode!=arm_handoff_mode:
  var transfer=(mode=='enter-seated'and arm_handoff_mode=='enter-boarding')or(mode=='exit-boarding'and arm_handoff_mode=='exit-seated')
  arm_handoff_source=rendered_arm_pose.duplicate()if transfer else {}
  arm_handoff_mode=mode
 var amount=smoothstep(boundary,boundary+ARM_HANDOFF_SECONDS,clock)
 _blend_arm_pose(arm_handoff_source,amount)
 if amount>=1:arm_handoff_source.clear()

func _seated_arm_targets()->void:
 # Reuse the seated hand contacts without posing the pelvis/spine or
 # advancing ignition, pedal, or steering-grip state a second time.
 var person=game.person;var body:Node3D=game.jeep.nodes.body
 if cabin_seat=='driver':
  var state:Dictionary=game.presentation_state if not game.presentation_state.is_empty()else game.state
  var wheel:Transform3D=body.global_transform*game.jeep.rests.steering_wheel
  for side in ['l','r']:
   var grip:Dictionary=person.steering_grips._hand(float(state.jeep.get('steered',0))*16.0,side=='l')
   var pole=person.rig.to_global(person._point('upperarm_'+side)+Vector3(.20 if side=='l'else -.20,-.65,-.06))
   person.reach_hand(side,wheel*Vector3(grip.point),wheel.basis*Vector3(grip.normal),wheel.basis*Vector3(grip.direction),1.0,float(grip.curl),pole)
 else:
  for side in ['l','r']:
   var hip=person.world_point('thigh_'+side);var knee=person.world_point('calf_'+side)
   person.reach_hand(side,hip.lerp(knee,.72)+body.global_basis.y*.075,body.global_basis.y,(knee-hip).normalized(),1.0,.20)

func _boarding_arm_transfer()->void:
 var progress=float(boarding_sample.progress)
 if progress<.78:return
 if boarding_arm_source.is_empty():boarding_arm_source=rendered_arm_pose.duplicate()if not rendered_arm_pose.is_empty()else _arm_pose()
 var amount=smoothstep(.78,.95,progress)
 if amount<=0:return
 var person=game.person;var from:Dictionary={};var to:Dictionary={}
 _blend_arm_pose(boarding_arm_source,0.0)
 for side in ['l','r']:from[side]=person._point('middle_02_'+side)
 for index in boarding_arm_targets:person.rig.set_bone_pose_rotation(index,boarding_arm_targets[index])
 person.rig.force_update_all_bone_transforms()
 _seated_arm_targets()
 for side in ['l','r']:to[side]=person._point('middle_02_'+side)
 for index in boarding_arm_source:
  var base=Transform3D(boarding_arm_source[index]).basis.get_rotation_quaternion();var full=person.rig.get_bone_pose_rotation(index)
  if boarding_arm_targets.has(index)and Quaternion(boarding_arm_targets[index]).dot(full)<0:full=-full
  elif not boarding_arm_targets.has(index)and base.dot(full)<0:full=-full
  boarding_arm_targets[index]=full;person.rig.set_bone_pose_rotation(index,base.slerpni(full,amount))
 person.rig.force_update_all_bone_transforms()
 # Local joint interpolation can arc the palm below both end contacts.
 # Keep the same blended wrist frame while its actual palm follows the
 # contact segment from the post pose into the wheel or seated support.
 for side in ['l','r']:_place_arm_palm(side,Vector3(from[side]).lerp(to[side],amount))

func _place_arm_palm(side:String,at:Vector3)->void:
 var person=game.person;var delta=at-person._point('middle_02_'+side)
 if delta.length_squared()<.000000000001:return
 var hand=person._bone('hand_'+side);var rig:Skeleton3D=person.rig
 person.Limb.solve(rig,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,hand.origin+delta,person._point('lowerarm_'+side))
 person.Limb.set_global_rotation(rig,rig.find_bone('hand_'+side),hand.basis)
 rig.force_update_all_bone_transforms()

func apply_pose()->void:
 var handoff=_prepare_arm_handoff()
 if action=='enter':
  var seat=Layout.seat(cabin_seat)
  if clock>.38 and clock<1.10:
   _handle_pose(seat.door,Service.envelope(clock,.38,.56,1.10))
   if handoff:_blend_arm_handoff('enter-approach',0.0)
  elif clock>=1.10 and clock<duration-1.05:
   game.person.pose_boarding(game.jeep,boarding_sample)
   if handoff:_boarding_arm_transfer();_blend_arm_handoff('enter-boarding',0.0)
  elif clock>=duration-1.05:
   if cabin_seat=='driver':game.person.pose_driver(game.jeep,game.presentation_state if not game.presentation_state.is_empty()else game.state)
   else:game.person.pose_rider(game.jeep,cabin_seat)
   if handoff:_blend_arm_handoff('enter-seated',duration-1.05)
   if clock<duration-.08:
    var door_weight=Service.envelope(clock,duration-1.05,duration-.85,duration-.08);var door_base=_arm_rotations()if handoff else {}
    var door_contact=_handle_pose(seat.door,door_weight,true,true)
    if handoff:_continuous_door_arm(door_base,door_contact)
 elif action=='exit':
  if clock<.90:
   if cabin_seat=='driver':game.person.pose_driver(game.jeep,game.presentation_state if not game.presentation_state.is_empty()else game.state,1.0,'',0.0,true)
   else:game.person.pose_rider(game.jeep,cabin_seat)
   if handoff:_blend_arm_handoff('exit-seated',0.0)
   var door_weight=Service.envelope(clock,0,.28,.90);var door_base=_arm_rotations()if handoff else {}
   var door_contact=_handle_pose(Layout.seat(cabin_seat).door,door_weight,false,true)
   if handoff:_continuous_door_arm(door_base,door_contact)
  elif clock<duration-.85:
   game.person.pose_boarding(game.jeep,boarding_sample)
   if handoff:_blend_arm_handoff('exit-boarding',.90)
  elif clock<duration-.03:
   _handle_pose(Layout.seat(cabin_seat).door,Service.envelope(clock,duration-.85,duration-.73,duration-.03),true)
   if handoff:_blend_arm_handoff('exit-ground',0.0)
 elif service_started and not action.is_empty():
  var body:Node3D=game.jeep.nodes.body;var anchor=Transform3D(body.global_basis,target(action));var side=service_side
  if action in ['tailgate','door-left','door-right']:
   anchor.basis=game.jeep.nodes['tailgate'if action=='tailgate'else 'door_left'if action=='door-left'else 'door_right'].global_basis
  var pose=Service.sample(action,clock,service_opening,anchor,body.global_transform,side)
  if action=='job':
   for contact in pose.hands:contact.point=game.cargo_model.global_position+body.global_basis*Vector3(-.22 if contact.side=='l'else .22,.08,.20)
  game.person.pose_contacts(pose)
 if handoff:rendered_arm_pose=_arm_pose();arm_handoff_clock=clock

func delivery_closeup_active()->bool:
 return preload("res://scripts/terrain_chunks.gd").enabled and action=="job" and cargo_unloading and service_started

func skip_delivery_closeup()->void:
 if not delivery_closeup_active():return
 clock=duration
 tick(0.)

func cancel_service()->void:
 if game.policy.mode!=game.policy.Mode.SERVICE:return
 game.finish_cargo_animation();game.canvas_action.clear();game.policy.cancel_service();action='';clock=0;service_started=false;game.walker.lock(false);game.person.request_motion('Standing',.25)
func reset()->void:
 game.finish_cargo_animation();game.canvas_action.clear();action='';clock=0;game.policy.reset_on_foot();boarding_sample.clear()
 if game.person.get_parent()!=game.walker:game.person.reparent(game.walker,false)
 game.person.transform=Transform3D.IDENTITY;game.person.request_motion('Standing',.2);game.person.key_reach=0
 game.walker.settle(stance('enter'),game.jeep.rotation.y-PI/2)

func _route_clear(id:String,at:Vector3)->bool:
 var space=game.get_world_3d().direct_space_state;var body:Node3D=game.jeep.nodes.body
 var difference=body.to_local(at)-Vector3(Layout.seat(id).entry);difference.y=0
 var query=PhysicsShapeQueryParameters3D.new();var sphere=SphereShape3D.new();sphere.radius=.20;query.shape=sphere;query.collision_mask=1;query.exclude=[game.world_extension.terrain_body.get_rid(),game.walker.get_rid()]
 for frame in range(21):
  var t=frame/20.0;var sample=Boarding.sample(id,t)
  var delta=difference*(1-smoothstep(0,.18,t));var hip:Vector3=body.to_global(Vector3(sample.hip)+delta)
  for offset in [Vector3.ZERO,Vector3(0,.34,0),Vector3(0,.57,0)]:
   query.transform=Transform3D(Basis.IDENTITY,hip+body.global_basis*offset)
   if not space.intersect_shape(query,1).is_empty():return false
  sphere.radius=.13
  for foot in [sample.left_foot,sample.right_foot]:
   query.transform=Transform3D(Basis.IDENTITY,body.to_global(Vector3(foot)+delta))
   if not space.intersect_shape(query,1).is_empty():return false
  sphere.radius=.20
 return true

func _approach_clear(at:Vector3)->bool:
 # Check the actual actor-to-stance path before disabling its capsule for
 # authored boarding. A clear doorway alone does not make this path clear.
 var origin:Vector3=game.walker.global_position
 var query=PhysicsShapeQueryParameters3D.new();query.shape=game.walker.capsule.shape;query.collision_mask=3
 query.exclude=[game.world_extension.terrain_body.get_rid(),game.walker.get_rid()]
 var steps=maxi(1,ceili(origin.distance_to(at)/.10))
 for frame in range(steps+1):
  var p=origin.lerp(at,float(frame)/steps);p.y=World.height_at(p.x,p.z)+.012
  query.transform=Transform3D(Basis.IDENTITY,p+game.walker.capsule.position)
  if not game.get_world_3d().direct_space_state.intersect_shape(query,1).is_empty():return false
 return true

func _follow_part(dt:float)->void:
 var node:Node3D=game.jeep.nodes['tailgate'if action=='tailgate'else 'door_left'if action=='door-left'else 'door_right']
 var normal=node.global_basis.z if action=='tailgate'else node.global_basis.x*service_side
 var goal=target(action)+normal*.35;goal.y=game.walker.global_position.y
 var delta=goal-game.walker.global_position;delta.y=0
 if delta.length()>.08:
  game.walker.lock(false)
  var f=Vector3(sin(game.camera_rig.yaw),0,cos(game.camera_rig.yaw));var r=Vector3(cos(game.camera_rig.yaw),0,-sin(game.camera_rig.yaw))
  game.walker.set_controls(Vector2(delta.normalized().dot(r),delta.normalized().dot(f)),game.camera_rig.yaw,false)
  var gap:float=delta.length()
  if gap>.20:
   clock=maxf(0,clock-dt)
   # The walker can slide along a wall without getting closer to the handle.
   if gap<follow_best_gap-.02:
    follow_best_gap=gap
    follow_blocked=0.
   else:follow_blocked+=dt
   if follow_blocked>1.5:
    var feedback:="There is no clear space to follow the panel."
    if committed:
     var part:="Tailgate" if action=="tailgate" else "Door"
     feedback=part+(" opened." if service_opening else " closed.")+" Step clear to continue."
    game.tell(feedback)
    cancel_service()
  else:
   follow_best_gap=INF
   follow_blocked=0.
 else:game.walker.lock(true);game.walker.turn_toward(target(action),dt)
