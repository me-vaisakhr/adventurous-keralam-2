extends SceneTree

const Terrain=preload("res://scripts/test_world.gd")
const Wheels=["front_left_wheel","front_right_wheel","rear_left_wheel","rear_right_wheel"]
const Keys=["FL","FR","RL","RR"]
var worst_arch:=0.
var worst_tread:=0.

func _initialize()->void:
	call_deferred("run")

func run()->void:
	var scene=load("res://main.tscn").instantiate()
	root.add_child(scene)
	var deadline:=Time.get_ticks_msec()+15000
	while scene.state.is_empty() and Time.get_ticks_msec()<deadline:await process_frame
	if scene.state.is_empty():
		scene.finish(1)
		return
	var frame:Dictionary=scene.state.duplicate(true)
	for z:float in [0.,225.]:
		for heading:float in [-PI/2.,PI/2.,-.9]:
			check_pose(scene,frame,z,heading)
	print("STATION WHEEL ALIGNMENT maximum arch displacement ",worst_arch," m, tread clearance ",worst_tread," m")
	scene.finish(int(worst_arch>.025 or worst_tread>.015))

func check_pose(scene,frame:Dictionary,z:float,heading:float)->void:
	var center:=Vector3(-10.,0.,z)
	center.y=Terrain.height_at(center.x,center.z)
	var rear:=Vector3(-cos(heading),0.,sin(heading))
	var right:=Vector3(sin(heading),0.,cos(heading))
	var normal:=Vector3(0,1,-.305 if z>0 else 0).normalized()
	frame.jeep.x=center.x
	frame.jeep.z=center.z
	frame.jeep.heading=heading
	frame.jeep.pitch=normal.dot(rear)/normal.y
	frame.jeep.roll=-normal.dot(right)/normal.y
	frame.look.base=center.y
	frame.look.heave=0.
	for i in 4:
		var hub:Vector3=center+rear*frame.geometry.wheelbase*(.5 if i>=2 else -.5)+right*frame.geometry.track*(.5 if i%2 else -.5)
		var grade:float=normal.dot(rear)/normal.y
		frame.look.ground[Keys[i]]=Terrain.height_at(hub.x,hub.z)-center.y+frame.geometry.wheelRadius*(sqrt(1.+grade*grade)-1.)
	var jeep=scene.jeep
	jeep.apply_state(frame,.016,scene.scenery)
	for axle in ["front_axle","rear_axle"]:
		var offset:float=jeep.nodes.body.to_local(jeep.nodes[axle].global_position).z-jeep.rests[axle].origin.z
		worst_arch=maxf(worst_arch,absf(offset))
	for wheel in Wheels:
		var hub:Node3D=jeep.nodes[wheel]
		var foot:=hub.global_position-normal.slide(hub.global_basis.x.normalized()).normalized()*float(frame.geometry.wheelRadius)
		worst_tread=maxf(worst_tread,absf(foot.y-Terrain.height_at(foot.x,foot.z)))
