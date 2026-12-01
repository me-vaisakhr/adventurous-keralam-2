extends Node3D

const Steps=preload("res://adventure/physics_pilot/depot_loading_steps.gd")
const Chassis=preload("res://adventure/physics_pilot/chassis.gd")
var interactive:=false
var native:bool
var status_label:Label
var current_camera:Camera3D
var physical_contact_ms:Array[float]=[]
var crate_samples:Array[float]=[]
var actual_saved_file:=false
var loaded_damage_ok:=false
var fixture:Dictionary
var step:=0
var gate:AnimatableBody3D
var opposite_gate:AnimatableBody3D
var crate:RigidBody3D
var car
var slope_car
var ghost:Node3D
var hit_step:=-1
var sustained:Array[float]=[]
var times:Array[float]=[]
var last_tick_us:int
var stair_height:=0.
var gate_open:=false
var gate_closed:=false
var recovered:=false
var pre_restore:Dictionary={}
var result:Dictionary={}
var slope_start:=Vector3.ZERO
var climb_high:=0.
var climb_low:=0.
var max_restore_drift:=0.
var peak_native_contacts:=0

func _ready()->void:
	native="--native-chassis" in OS.get_cmdline_user_args()
	interactive="--drive" in OS.get_cmdline_user_args()
	# Rotation maps the lab's +X approach onto the estate's south gate at Z 372.
	position=Vector3(32,13.6,377)
	rotation.y=PI*.5
	fixture=JSON.parse_string(FileAccess.get_file_as_string(OS.get_environment("AK_PHYSICS_FIXTURE")))
	var backend:=str(ProjectSettings.get_setting("physics/3d/physics_engine"))
	if native and backend!="Jolt Physics":
		push_error("Native chassis requires the Jolt Physics comparison project")
		get_tree().quit(2);return
	result={"backend":backend,"solver":PhysicsServer3D.get_class(),"mode":"native-chassis" if native else "bridge-props","tickHz":Engine.physics_ticks_per_second}
	block(StaticBody3D.new(),Vector3(0,-.3,0),Vector3(40,.6,24),1)
	gate=AnimatableBody3D.new()
	block(gate,Vector3(5,.57,2.5),Vector3(.13,1.05,2.5),2,Vector3(0,0,-1.25))
	gate.set_meta("damage_id","depot/gate/EastLeaf")
	opposite_gate=AnimatableBody3D.new()
	block(opposite_gate,Vector3(5,.57,-2.5),Vector3(.13,1.05,2.5),2,Vector3(0,0,1.25))
	opposite_gate.set_meta("damage_id","depot/gate/WestLeaf")
	# A loose tea crate rests on the upper tread; a separate animated leaf tests open/closed clearance.
	for i in Steps.TREADS:
		block(StaticBody3D.new(),Steps.tread_center(i)+Vector3(0,0,4),Steps.tread_size(i),1)
	crate=Steps.make_crate(self,Vector3(1,1.8,4))
	var camera:=Camera3D.new()
	current_camera=camera
	add_child(camera);camera.position=Vector3(11,8,13);camera.look_at(to_global(Vector3.ZERO))
	var sun:=DirectionalLight3D.new();add_child(sun);sun.rotation_degrees=Vector3(-55,-25,0);sun.light_energy=1.5
	if native:
		var parked:Dictionary=fixture.handoff
		car=make_car(Vector3(parked.x,.76,parked.z))
		car.rotation.y=parked.heading
		car.cargo_kg=parked.cargoKg
		car.low_range=parked.transfer=="4L"
		car.selected_gear=parked.gear
		car.damage=parked.damage
		car.sequence=parked.lastImpactId
		result["parkedBridgeHandoff"]=parked
		# Separate inclined strip starts above the floor, so load-bearing rays have only one surface.
		var slope:=StaticBody3D.new()
		block(slope,Vector3(0,3.5,-7),Vector3(28,.3,3),1)
		slope.rotation.z=deg_to_rad(10)
		slope_start=Vector3(-8.,3.5-8.*tan(slope.rotation.z)+.95,-7.)
		slope_car=make_car(slope_start)
		slope_car.rotation.z=slope.rotation.z
	else:
		ghost=Node3D.new();add_child(ghost)
		visual(ghost,Vector3(fixture.spec.length,.64,fixture.spec.width),Vector3(0,.7,0))
	if interactive:
		status_label=Label.new()
		add_child(status_label)
		status_label.position=Vector2(20,20)
		car.selected_gear="1"
		slope_car.freeze=true
		gate.rotation.y=PI*.5
		opposite_gate.rotation.y=-PI*.5
	last_tick_us=Time.get_ticks_usec()

func make_car(at:Vector3):
	var body:=Chassis.new()
	body.spec=fixture.spec;body.position=at
	add_child(body)
	if interactive and car==null:
		var document:=GLTFDocument.new()
		var gltf:=GLTFState.new()
		var path:=OS.get_environment("AK_PHYSICS_JEEP_ASSET")
		if document.append_from_file(path,gltf)==OK:
			var jeep_model=document.generate_scene(gltf) as Node3D
			body.add_child(jeep_model)
			jeep_model.rotation.y=-PI/2
			jeep_model.position.y=-.76
		else:visual(body,Vector3(fixture.spec.length,.64,fixture.spec.width),Vector3.ZERO)
	else:visual(body,Vector3(fixture.spec.length,.64,fixture.spec.width),Vector3.ZERO)
	return body

func visual(parent:Node3D,size:Vector3,at:Vector3)->void:
	var mesh:=MeshInstance3D.new()
	var box:=BoxMesh.new();box.size=size;mesh.mesh=box
	parent.add_child(mesh);mesh.position=at

func block(body:PhysicsBody3D,at:Vector3,size:Vector3,layer:int,offset:=Vector3.ZERO)->void:
	body.position=at;body.collision_layer=layer
	var collider:=CollisionShape3D.new()
	var box:=BoxShape3D.new();box.size=size;collider.shape=box
	body.add_child(collider);collider.position=offset
	add_child(body);visual(body,size,offset)

func _physics_process(_delta:float)->void:
	var now:=Time.get_ticks_usec()
	times.append((now-last_tick_us)/1000.);last_tick_us=now
	step+=1
	if interactive:
		car.throttle=1.0 if Input.is_physical_key_pressed(KEY_W) else 0.0
		car.brake=1.0 if Input.is_physical_key_pressed(KEY_S) else 0.0
		car.steer=(float(Input.is_physical_key_pressed(KEY_A))-float(Input.is_physical_key_pressed(KEY_D)))*float(fixture.spec.lock)
		current_camera.global_position=car.global_position-car.global_basis.x*7.+Vector3.UP*3.8
		current_camera.look_at(car.global_position+Vector3.UP*.4)
		status_label.text="Native Jolt chassis  |  First gear · %s  |  %.1f km/h\nW throttle · S brake · A/D steer · L range · G gate · Esc quit"%["4L" if car.low_range else "4H",car.linear_velocity.length()*3.6]
		return
	# The physical gate uses the same hinge point and geometry for both backends.
	if step==1:gate.rotation.y=PI*.5;opposite_gate.rotation.y=-PI*.5
	if step==30:gate_open=not gate_across_lane()
	if step>30 and step<=90:
		gate.rotation.y=lerpf(PI*.5,0.,(step-30)/60.);opposite_gate.rotation.y=-gate.rotation.y
	if step==94:gate_closed=gate_across_lane()
	if step==140:stair_height=crate.position.y
	if step>140 and step<=260 and crate.get_contact_count()>0:crate_samples.append(times[-1])
	if native:
		native_step()
	else:
		var index:=mini(step-1,fixture.frames.size()-1)
		var row:Array=fixture.frames[index]
		ghost.position=Vector3(row[0],row[1],row[2]);ghost.rotation.y=row[3]
		hit_step=fixture.hitStep+1
		if step==fixture.frames.size():finish()
	if hit_step>0 and step>hit_step and step<=hit_step+120:sustained.append(times[-1])

func gate_across_lane()->bool:
	var q:=PhysicsRayQueryParameters3D.create(to_global(Vector3(3.5,.75,.96)),to_global(Vector3(6.5,.75,.96)),2)
	return not get_world_3d().direct_space_state.intersect_ray(q).is_empty()

func native_step()->void:
	if step<95:car.brake=1.;slope_car.brake=1.
	if step==95:
		var path:=OS.get_environment("AK_PHYSICS_CHECKPOINT")
		var file:=FileAccess.open(path,FileAccess.WRITE)
		file.store_string(JSON.stringify(slope_car.checkpoint()));file.close()
		pre_restore=JSON.parse_string(FileAccess.get_file_as_string(path))
		actual_saved_file=not pre_restore.is_empty()
		slope_start=slope_car.position
		car.selected_gear="1";slope_car.selected_gear="1"
		car.brake=0.;car.throttle=.68
		slope_car.brake=0.;slope_car.throttle=.65
	if car.events.size()>0 and hit_step==-1:hit_step=step
	if step==185:
		climb_high=slope_car.position.x-slope_start.x
		recovered=slope_car.restore_checkpoint(pre_restore)
		slope_car.brake=1.;slope_car.throttle=0.
	if step==190:
		max_restore_drift=slope_car.position.distance_to(slope_start)
		slope_car.selected_gear="1";slope_car.low_range=true;slope_car.brake=0.;slope_car.throttle=.65
	if step==280:
		climb_low=slope_car.position.x-slope_start.x
		slope_car.throttle=0.;slope_car.brake=1.
	if hit_step>0 and step>hit_step and step<=hit_step+120 and not car.contacts.is_empty():
		physical_contact_ms.append(times[-1])
	if step==300:
		var damaged:Dictionary=car.checkpoint()
		var record:=ConfigFile.new()
		record.set_value("chassis","damaged",damaged)
		var path:=OS.get_environment("AK_PHYSICS_CHECKPOINT")+".cfg"
		var serialized:=record.save(path)==OK
		var restored:=ConfigFile.new()
		if serialized and restored.load(path)==OK:
			var loaded:Dictionary=restored.get_value("chassis","damaged")
			loaded_damage_ok=car.restore_checkpoint(loaded) and car.damage==damaged.damage and car.sequence==damaged.sequence
		car.throttle=0.;car.brake=1.
	if step>=330:finish()

func stats(values:Array[float])->Dictionary:
	if values.is_empty():return {}
	var sorted:=values.duplicate();sorted.sort()
	return {"p50":sorted[ceili(sorted.size()*.50)-1],"p95":sorted[ceili(sorted.size()*.95)-1],"p99":sorted[ceili(sorted.size()*.99)-1],"max":sorted[-1]}

func finish()->void:
	var cargo_ok:=absf(stair_height-.84)<.035 and crate.linear_velocity.length()<.1
	result.merge({"estateGateWorldZ":to_global(Vector3(5,0,0)).z,"crateStaticContactIntervalsMs":stats(crate_samples),"crateStaticContactTicks":crate_samples.size()})
	result.merge({"gateOpen":gate_open,"gateClosed":gate_closed,"crateRestHeight":stair_height,"crateStableOnStair":cargo_ok,"loadedJeepKg":fixture.spec.mass+fixture.spec.person+30.,"firstImpactFrameMs":times[hit_step-1] if hit_step>0 else null,"sustainedContactWindowMs":stats(sustained),"sustainedWindowFrames":sustained.size(),"allFramesMs":stats(times)})
	var ok:=gate_open and gate_closed and cargo_ok and crate_samples.size()==120 and hit_step>0 and sustained.size()>=119
	if native:
		result.merge({"impulseOwner":"Jolt Physics","damageOwner":"native contact observer","reportedImpacts":car.events,"firstGear10DegreeClimbM":climb_high,"lowRange10DegreeClimbM":climb_low,"restored":recovered,"restorePoseErrorM":max_restore_drift,"savedOnDisk":actual_saved_file,"restoredDamageAndSequence":loaded_damage_ok,"actualChassisContactFrames":physical_contact_ms.size(),"actualChassisContactMs":stats(physical_contact_ms),"restoreEvents":slope_car.events.size(),"nativeGateStopX":car.position.x})
		ok=ok and car.events.size()==1 and car.position.x<3.5 and climb_high>.5 and climb_low>climb_high and recovered and max_restore_drift<.15 and slope_car.events.is_empty() and loaded_damage_ok and actual_saved_file and physical_contact_ms.size()>90
	else:
		result.merge({"impulseOwner":"production bridge","damageOwner":"production bridge","impact":fixture.impact,"damage":fixture.damage})
	result.pass=ok
	var output:=FileAccess.open(OS.get_environment("AK_PHYSICS_REPORT"),FileAccess.WRITE)
	output.store_string(JSON.stringify(result,"  "));output.close()
	print("COURTYARD ",JSON.stringify(result))
	set_physics_process(false)
	get_tree().quit(0 if ok else 1)

func _unhandled_key_input(event:InputEvent)->void:
	if not interactive or not event is InputEventKey or not event.pressed or event.echo:return
	match event.physical_keycode:
		KEY_ESCAPE:get_tree().quit()
		KEY_L:
			if car.linear_velocity.length()<.3:car.low_range=not car.low_range
		KEY_G:
			gate.rotation.y=0. if absf(gate.rotation.y)>.1 else PI*.5
			opposite_gate.rotation.y=-gate.rotation.y
