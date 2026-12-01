extends CharacterBody3D
const Person=preload('res://adventure/playable_person.gd')
var gait:Dictionary=preload("res://adventure/villager_profile.gd").traits([32,72,174,100])
var visual:Node3D
var capsule:CollisionShape3D
var move_input=Vector2.ZERO
var view_yaw=0.0
var running=false
var locked=false
var travel=0.0
signal deep_water
var water_warning:=false
var ground_speed:=1.
var drawing_well:RefCounted
var resting_on:=""
var rest_exit:=Transform3D.IDENTITY
var rest_anchor:=Vector3.ZERO
var moved=0.0
var last_ground=Vector3.ZERO

func _ready()->void:
 name='Ravi';collision_layer=4;collision_mask=3;floor_snap_length=.40;floor_max_angle=deg_to_rad(48);floor_constant_speed=true
 capsule=CollisionShape3D.new();var shape=CapsuleShape3D.new();shape.radius=.23;shape.height=1.64;capsule.shape=shape;capsule.position.y=.83;add_child(capsule)
 visual=Person.new();visual.name='Person';add_child(visual)

func set_controls(input:Vector2,yaw:float,jog:bool)->void:move_input=input.limit_length();view_yaw=yaw;running=jog
func lock(value:bool)->void:
 locked=value
 if value:velocity=Vector3.ZERO;move_input=Vector2.ZERO
func set_collision(value:bool)->void:capsule.set_deferred('disabled',not value)

func _physics_process(dt:float)->void:
 if locked:return
 var forward=Vector3(sin(view_yaw),0,cos(view_yaw));var right=Vector3(cos(view_yaw),0,-sin(view_yaw))
 var direction=forward*move_input.y+right*move_input.x
 var depth:=preload("res://scripts/water_depth.gd").immersed_depth(position.x,position.z) if position.y<.23 else 0.
 if depth>.10:running=false
 var speed=float(gait.run if running else gait.walk)*ground_speed/(1.+depth*2.8)
 var acceleration=(8.0 if direction.length()>.01 else 10.0)*float(gait.action)
 velocity.x=move_toward(velocity.x,direction.x*speed,acceleration*dt);velocity.z=move_toward(velocity.z,direction.z*speed,acceleration*dt)
 if not is_on_floor():velocity.y-=18.0*dt
 elif velocity.y<0:velocity.y=-.15
 if direction.length()>.08:rotation.y=lerp_angle(rotation.y,atan2(direction.x,direction.z),1-exp(-dt*12*float(gait.action)))
 var next:=position+velocity*dt
 var next_depth:=preload("res://scripts/water_depth.gd").immersed_depth(next.x,next.z)
 if position.y<.23 and next_depth>.72*float(gait.scale.y) and next_depth>depth+.00001:
  velocity.x=0.;velocity.z=0.
  if not water_warning:deep_water.emit()
  water_warning=true
 elif next_depth<.60*float(gait.scale.y):water_warning=false
 if is_on_floor():step_up(Vector3(velocity.x,0,velocity.z)*dt)
 var before=global_position;move_and_slide();moved=Vector2(global_position.x-before.x,global_position.z-before.z).length();travel+=moved
 if is_on_floor():last_ground=global_position

func step_up(travel_delta:Vector3)->void:
 if travel_delta.length_squared()<.000001:return
 var ahead:=travel_delta.normalized()*(travel_delta.length()+.065)
 var contact:=KinematicCollision3D.new()
 if not test_move(global_transform,ahead,contact) or contact.get_normal().y>.70:return
 var lift:=Vector3.UP*.19
 if test_move(global_transform,lift):return
 var raised:=global_transform.translated(lift)
 if test_move(raised,ahead):return
 if not test_move(raised.translated(ahead),-lift,contact) or contact.get_normal().y<.72:return
 var rise:=lift.y+contact.get_travel().y
 if rise>.006:global_position.y+=rise+.002

func animate(dt:float)->void:
 if not is_instance_valid(visual):return
 if not locked:visual.locomotion(Vector2(velocity.x,velocity.z).length(),running)
 visual.tick(dt)
 if drawing_well!=null:
  if drawing_well.busy.get("well",false):
   visual.pose_contacts(preload("res://adventure/well_motion.gd").sample(drawing_well,global_basis))
  else:
   drawing_well=null
   lock(false)
 elif resting_on=="chair":
  visual.sit_on_chair(rest_anchor)
 elif resting_on=="bed":
  # Lay the spine along the mattress with the face up and the head at the pillow.
  visual.global_position+=rest_anchor+Vector3.UP*.13-visual.world_point("pelvis")
 if not locked and is_on_floor() and get_floor_normal().y<.998 and visual.motion in ["Standing","Walk","Jog"]:
  fit_feet_to_slope()

func fit_feet_to_slope()->void:
 var contacts:Array=[]
 var lower:=0.
 for side in ["l","r"]:
  var ankle:Vector3=visual.world_point("foot_"+side)
  var query:=PhysicsRayQueryParameters3D.create(ankle+Vector3.UP*.40,ankle-Vector3.UP*.65,3,[get_rid()])
  var hit:=get_world_3d().direct_space_state.intersect_ray(query)
  if hit.is_empty() or hit.normal.y<.55:return
  # Retain the animated swing height while placing each foot on its own support plane.
  var target:=ankle
  target.y=hit.position.y+maxf(.065*float(gait.scale.y),ankle.y-global_position.y)
  lower=minf(lower,target.y-ankle.y)
  contacts.append({"side":side,"target":target,"normal":hit.normal})
 visual.place_pelvis(visual.world_point("pelvis")+Vector3.UP*lower)
 for contact in contacts:
  var side:String=contact.side
  var knee:Vector3=visual.world_point("calf_"+side)
  var pole:=knee+global_basis.z*.32
  var bone:int=visual.rig.find_bone("foot_"+side)
  var foot_basis:Basis=visual.rig.get_bone_global_pose(bone).basis.orthonormalized()
  var up_local:Vector3=visual.rig.global_basis.orthonormalized().inverse()*Vector3.UP
  var normal_local:Vector3=visual.rig.global_basis.orthonormalized().inverse()*Vector3(contact.normal)
  visual.Limb.solve(visual.rig,"thigh_"+side,"calf_"+side,"foot_"+side,visual.rig.to_local(contact.target),visual.rig.to_local(pole))
  visual.Limb.set_global_rotation(visual.rig,bone,Basis(Quaternion(up_local.normalized(),normal_local.normalized()))*foot_basis)
 visual.rig.force_update_all_bone_transforms()

func draw_well(tools:RefCounted)->void:
 var center:Vector3=tools.points.well
 var stance:=center+Vector3(1.16,0,.92)
 stance.y=preload("res://scripts/test_world.gd").height_at(stance.x,stance.z)
 var forward:=center+Vector3(1.0,0,.49)-stance
 settle(stance,atan2(forward.x,forward.z))
 lock(true)
 drawing_well=tools
 visual.request_motion("Standing",.12)

func rest_on_furniture(item:String,anchor:Vector3)->void:
 rest_exit=global_transform
 resting_on=item
 rest_anchor=anchor
 lock(true)
 set_collision(false)
 global_position=anchor
 rotation.y=0.
 visual.rotation.x=-PI*.5 if item=="bed" else 0.
 visual.request_motion("Chair" if item=="chair" else "Standing",.01)
 animate(.016)

func leave_furniture()->void:
 if resting_on.is_empty():return
 settle(rest_exit.origin,rest_exit.basis.get_euler().y)
 visual.request_motion("Standing",.12)

func settle(at:Vector3,facing:float)->void:
 drawing_well=null
 if not resting_on.is_empty():
  resting_on=""
  visual.transform=Transform3D.IDENTITY
 global_position=at;rotation.y=facing;velocity=Vector3.ZERO;last_ground=at
 lock(false);set_collision(true)

func turn_toward(target:Vector3,dt:float)->void:
 var d=target-global_position
 if Vector2(d.x,d.z).length()>.01:rotation.y=lerp_angle(rotation.y,atan2(d.x,d.z),1-exp(-dt*9))

func fit_profile(values:Array)->void:
 gait=preload("res://adventure/villager_profile.gd").traits(values)
 var shape:=capsule.shape as CapsuleShape3D
 shape.radius=.23*float(gait.scale.x)
 shape.height=1.64*float(gait.scale.y)
 capsule.position.y=shape.height*.5+.01
