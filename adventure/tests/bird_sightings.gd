extends SceneTree

class Village extends Node3D:
	var scenery=preload("res://scripts/scenery.gd").new()
	var world_extension=preload("res://adventure/world_extension.gd").new()
	var weather=preload("res://adventure/village_weather.gd").new()
	var walker=Node3D.new()
	var policy=preload("res://adventure/control_state.gd").new()
	var adventure_hud=self
	var adventure_ready=false
	var focused=true
	var menu_open=false
	func is_map_open():return false

func _initialize():
	run.call_deferred()

func run():
	preload("res://scripts/water_depth.gd").active=true
	var v=Village.new()
	root.add_child(v)
	v.add_child(v.walker)
	v.scenery.life.livestock_seed=5279
	v.add_child(v.scenery)
	v.add_child(v.world_extension)
	v.world_extension.setup(v.scenery)
	v.scenery.start_landscape(false)
	v.add_child(v.weather)
	var f=preload("res://scripts/village_birds.gd").new()
	v.add_child(f)
	f.setup(v)
	f.set_physics_process(false)
	await physics_frame
	await physics_frame
	v.adventure_ready=true
	var workshop:Vector3=v.scenery.homes[5].front
	var cam:=Camera3D.new()
	v.add_child(cam)
	cam.fov=62.
	var rig=preload("res://adventure/camera_rig.gd").new()
	var target=Vector3(1.58,1.15,.18)+Vector3(cos(rig.yaw),0,-sin(rig.yaw))*.28
	cam.position=target+Vector3(sin(rig.yaw)*cos(rig.pitch),sin(rig.pitch),cos(rig.yaw)*cos(rig.pitch))*rig.distance
	cam.look_at(target)
	var cam_flights={}
	var cam_branches={}

	var seen=[{}, {}, {}]
	var perched=[{}, {}, {}]
	var first=[INF,INF,INF]
	var eyes=[cam.global_position, workshop+Vector3(0,1.6,2.), Vector3(-25,1.6,0)]
	var seconds=[0.,0.,0.]
	# Advance the normal scheduler, sampling nearby unobstructed sightings at 10 Hz.
	var shapes={}
	for i in 3600:
		f._physics_process(1./60.)
		if i%6:continue
		for j in eyes.size():
			var flying=false
			for b in f.birds:
				var pos:Vector3=b.actor.global_position+Vector3.UP*.15
				if pos.distance_to(eyes[j])>30.:continue
				var ray=PhysicsRayQueryParameters3D.create(eyes[j],pos,3)
				if not v.get_world_3d().direct_space_state.intersect_ray(ray).is_empty():continue
				if b.motion=="flight":
					flying=true
					first[j]=minf(first[j],i/60.)
					seen[j][b.actor.name]=true
					if j==0 and cam.is_position_in_frustum(pos):cam_flights[b.actor.name]=true
				elif b.site.pose=="branch":
					var tree=b.site.support
					if not shapes.has(tree.mesh):shapes[tree.mesh]=tree.mesh.generate_triangle_mesh()
					if shapes[tree.mesh].intersect_segment(tree.to_local(eyes[j]),tree.to_local(pos)).is_empty():
						perched[j][b.actor.name]=true
						if j==0 and cam.is_position_in_frustum(pos):cam_branches[b.actor.name]=true
			if flying:seconds[j]+=.1
	print("Starting view: flying ",cam_flights.keys(),", perching ",cam_branches.keys())
	print("First flights (seconds) ",first,", time in sight ",seconds,", nearby flying ",seen,", branch sightings ",perched)
	var passed = not cam_branches.is_empty() and not cam_flights.is_empty() and first[0]<=4. and seconds[1]>=10. and perched.all(func(s):return not s.is_empty())
	v.free()
	quit(0 if passed else 1)
