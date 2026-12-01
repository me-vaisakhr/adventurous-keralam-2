extends RigidBody3D

# Experimental native owner. Never instantiated by the bridge-driven adventure.
# The backend resolves chassis collisions; the observer records damage without adding impulses.
const WHEELS=[Vector3(1.1557,0,-.65),Vector3(1.1557,0,.65),Vector3(-1.1557,0,-.65),Vector3(-1.1557,0,.65)]
var throttle:=0.
var brake:=0.
var steer:=0.
var low_range:=false
var selected_gear:="N"
var cargo_kg:=30.
var spec:Dictionary
var damage:=0.
var contacts:Dictionary={}
var events:Array=[]
var wheel_loads:=[0.,0.,0.,0.]
var drive_force:=0.
var restore_pose:Dictionary={}
var sequence:=0

func _ready()->void:
	mass=float(spec.mass)+float(spec.person)+cargo_kg
	continuous_cd=true
	can_sleep=false
	contact_monitor=true
	max_contacts_reported=16
	collision_layer=4
	collision_mask=3
	angular_damp=.35
	linear_damp=.04
	var box:=BoxShape3D.new()
	box.size=Vector3(spec.length,.64,spec.width)
	var shape:=CollisionShape3D.new()
	shape.shape=box
	add_child(shape)

func checkpoint()->Dictionary:
	return {"version":1,"at":var_to_str(global_transform),"range":"4L" if low_range else "4H","gear":selected_gear,"cargoKg":cargo_kg,"damage":damage,"sequence":sequence}

func restore_checkpoint(save:Dictionary)->bool:
	if save.get("version")!=1 or save.get("range") not in ["4H","4L"] or save.get("gear") not in ["1","N"]:return false
	var pose=str_to_var(save.get("at",""))
	if not pose is Transform3D or not pose.is_finite():return false
	for key in ["cargoKg","damage","sequence"]:
		if typeof(save.get(key)) not in [TYPE_INT,TYPE_FLOAT] or not is_finite(float(save[key])) or save[key]<0:return false
	if save.cargoKg>1000. or save.damage>1000. or fmod(float(save.sequence),1.)!=0:return false
	restore_pose={"at":pose}
	low_range=save.range=="4L"
	selected_gear=save.gear
	cargo_kg=float(save.cargoKg)
	mass=float(spec.mass)+float(spec.person)+cargo_kg
	damage=save.damage
	sequence=save.sequence
	return true

func _integrate_forces(state:PhysicsDirectBodyState3D)->void:
	if not restore_pose.is_empty():
		state.transform=restore_pose.at
		state.linear_velocity=Vector3.ZERO
		state.angular_velocity=Vector3.ZERO
		restore_pose.clear()
		contacts.clear()
		return
	var basis:=state.transform.basis
	var available:float=spec.engine.spec.torque.nm*float(spec.gears["1"])*float(spec.axle)*(.82/float(spec.wheelRadius))
	available*=float(spec.transfer.low) if low_range else float(spec.transfer.high)
	var rpm_limit:float=spec.engine.spec.redline*TAU/60.*float(spec.wheelRadius)/(float(spec.gears["1"])*float(spec.axle)*(float(spec.transfer.low) if low_range else 1.))
	var along:=state.linear_velocity.dot(basis.x)
	drive_force=throttle*available*clampf((rpm_limit-along)/maxf(1.,rpm_limit*.25),0.,1.) if selected_gear=="1" else 0.
	for i in WHEELS.size():
		var offset:Vector3=basis*WHEELS[i]
		var mount:=state.transform.origin+offset
		var ray:=PhysicsRayQueryParameters3D.create(mount,mount-basis.y*.95,1)
		ray.exclude=[get_rid()]
		var hit:=state.get_space_state().intersect_ray(ray)
		wheel_loads[i]=0.
		if hit.is_empty():continue
		var normal:Vector3=hit.normal
		var contact_offset:Vector3=hit.position-state.transform.origin
		var velocity:=state.linear_velocity+state.angular_velocity.cross(contact_offset)
		var spring:float=spec.springs.front if i<2 else spec.springs.rear
		var compression:=.82-mount.distance_to(hit.position)
		var load:=clampf(spring*compression-float(spec.springs.damper)*velocity.dot(normal),0.,mass*9.81*.9)
		wheel_loads[i]=load
		var forward:=basis.x.rotated(basis.y,steer if i<2 else 0.).slide(normal).normalized()
		var side:=forward.cross(normal).normalized()
		var longitudinal:=drive_force*.25-clampf(velocity.dot(forward)*mass*brake*2.,-load,load)
		var lateral:float=-velocity.dot(side)*mass*1.6
		var tyre:Vector3=(forward*longitudinal+side*lateral).limit_length(load*.82)
		state.apply_force(normal*load+tyre,contact_offset)
	var touching:Dictionary={}
	for i in state.get_contact_count():
		var body=state.get_contact_collider_object(i)
		if not is_instance_valid(body) or not body.has_meta("damage_id"):continue
		var id:String=body.get_meta("damage_id")
		touching[id]=float(touching.get(id,0.))+state.get_contact_impulse(i).length()
	for id in touching:
		if contacts.get(id,false):continue
		if float(touching[id])/mass<.5:continue
		sequence+=1
		damage+=float(touching[id])/mass*.01
		contacts[id]=true
		events.append({"id":sequence,"obstacle":id,"solverImpulseNs":touching[id],"damage":damage})
	for id in contacts.keys():
		if not touching.has(id):contacts.erase(id)
