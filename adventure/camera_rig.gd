extends RefCounted
const EXTERIOR_LAYERS := 1 | 2 | 4 # Village, water and full character.
const INTERIOR_LAYERS := 1 | 2 | 8 # Village, water and cockpit body.
var yaw=-.42
var pitch=.18
var distance=4.4
var vehicle_view=0
var look_hold=0.0
var interior_yaw=0.0
var interior_pitch=-.65
var local_head=Vector3(.37,1.65,.15)
var initialized=false

func mouse(delta:Vector2,driving:bool)->void:
 if driving and vehicle_view==1:
  interior_yaw=clampf(interior_yaw-delta.x*.003,-1.25,1.25);interior_pitch=clampf(interior_pitch-delta.y*.0025,-.90,.65)
 else:yaw-=delta.x*.004;pitch=clampf(pitch+delta.y*.003,-.12,1.1)
 look_hold=2.5
func cycle(driving:bool)->void:
 if driving:vehicle_view=(vehicle_view+1)%3
 else:distance=6.2 if distance<5.0 else 4.4
 interior_yaw=0;interior_pitch=-.65
func zoom(amount:float)->void:distance=clampf(distance+amount,2.4,7.5)

func update(game:Node3D,dt:float)->void:
 if not is_instance_valid(game.walker):return
 var camera:Camera3D=game.camera;var driving=game.policy.mode in [game.policy.Mode.DRIVING,game.policy.Mode.RIDING,game.policy.Mode.ENTERING,game.policy.Mode.EXITING]
 if game.walker.drawing_well!=null and game.walker.drawing_well.close_view:
  var tools=game.walker.drawing_well
  var focus:Vector3=tools.pot_site+Vector3.UP*.85
  camera.global_position=focus+Vector3(1.10,.43,-.42)
  camera.look_at(focus);camera.fov=49;return
 look_hold=maxf(0,look_hold-dt)
 var target=game.walker.global_position+Vector3(0,1.15,0)
 var desired:Vector3
 var body:Node3D=game.jeep.nodes.body
 if driving:
  target=game.person.global_position+Vector3(0,1.12,0)
  if vehicle_view==1 and game.policy.is_seated():
   camera.fov=82;camera.cull_mask=INTERIOR_LAYERS
   var head=game.person.eye_world_position()
   var measured=body.to_local(head)

   local_head=measured if not initialized else local_head.lerp(measured,1-exp(-dt*24))
   # Seat-relative filtering follows the vehicle immediately; world-space
   # damping here would leave the camera behind the moving cabin.
   camera.global_position=body.to_global(local_head)
   var seat=preload('res://adventure/occupant_layout.gd').seat(game.policy.seat_id)
   var aim=body.global_basis*Basis(Vector3.UP,float(seat.yaw)+PI+interior_yaw)*Basis(Vector3.RIGHT,interior_pitch+(.35 if game.policy.mode==game.policy.Mode.RIDING else 0.0))
   var sight=-aim.z
   if game.policy.seat_id=='driver'and game.person.key_reach>.001 and look_hold<=0:
    var key=game.person._fixture(game.jeep,'key_bow',Vector3(.27,1.13,-.2057))
    sight=sight.slerp((key-camera.global_position).normalized(),game.person.key_reach*.80);camera.fov=lerpf(82,92,game.person.key_reach)
   camera.look_at(camera.global_position+sight*8,Vector3.UP.lerp(body.global_basis.y,.15).normalized())
   initialized=true;return
  camera.fov=58;camera.cull_mask=EXTERIOR_LAYERS
  if vehicle_view==0 and look_hold<=0:
   var behind=body.global_basis.z;yaw=lerp_angle(yaw,atan2(behind.x,behind.z),1-exp(-dt*1.8));pitch=lerpf(pitch,.25,1-exp(-dt*1.5))
  var reach=6.1 if vehicle_view==0 else 7.3
  target=game.jeep.global_position+Vector3(0,1.10,0)
  desired=target+Vector3(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch))*reach
 else:
  camera.fov=62;camera.cull_mask=EXTERIOR_LAYERS
  if game.walker.resting_on=="bed":target=game.walker.rest_anchor+Vector3.UP*.20
  elif game.walker.resting_on=="chair":target=game.walker.rest_anchor+Vector3.UP*.38
  if game.water_lift.active:
   var wheel:Node3D=game.water_lift
   target=wheel.to_global(Vector3(0,1.02,.60))
   if look_hold<=0:
    var across:Vector3=wheel.global_basis*Vector3(-1,0,.25)
    yaw=lerp_angle(yaw,atan2(across.x,across.z),1.-exp(-dt*3.))
    pitch=lerpf(pitch,.42,1.-exp(-dt*3.))
   camera.fov=48
  var shoulder=Vector3(cos(yaw),0,-sin(yaw))*.28;target+=shoulder
  desired=target+Vector3(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch))*distance
 if game.director and game.director.delivery_closeup_active():
  target=game.cargo_model.global_position.lerp(game.walker.global_position+Vector3.UP*1.3,.28)
  desired=target+body.global_basis*Vector3(game.director.service_side*1.85,.65,1.45)
  camera.fov=50
 var ray=PhysicsRayQueryParameters3D.create(target,desired,1 if driving else 3)
 ray.exclude=[game.walker.get_rid()]
 var hit=game.get_world_3d().direct_space_state.intersect_ray(ray)
 if not hit.is_empty():desired=hit.position+hit.normal*.20
 if not initialized or camera.global_position.distance_to(desired)>20:camera.global_position=desired
 else:camera.global_position=camera.global_position.lerp(desired,1-exp(-dt*9))
 camera.look_at(target,Vector3.UP);initialized=true
