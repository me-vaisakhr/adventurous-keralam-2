extends SceneTree
func _initialize() -> void: call_deferred('run')
func run() -> void:
	var scene := (load('res://main.tscn') as PackedScene).instantiate()
	root.add_child(scene)
	var ready_deadline := Time.get_ticks_msec()+15000
	while scene.state.is_empty() and Time.get_ticks_msec()<ready_deadline:await process_frame
	if scene.state.is_empty():
		push_error('Simulation did not become ready')
		scene.finish(1)
		return
	await process_frame
	scene.set_process(false)
	var v: Node3D = scene.jeep
	var candidates: Array[MeshInstance3D] = []
	for part in ['fitted_cowl','firewall','radiator_wing_bridge_left','radiator_wing_bridge_right','front_inner_apron_left','front_inner_apron_right','formed_front_fender','formed_front_fender_001','formed_front_fender.001','entry_sill_left','entry_sill_right']:
		if v.nodes.has(part): candidates.append(v.nodes[part])
	for part in v.nodes:
		if String(part).begins_with('front_damper_mount_'):candidates.append(v.nodes[part])
	for damper in v.gear_visual.dampers:
		damper.body.name='damper_body_'+String(damper.top.name)
		damper.rod.name='damper_rod_'+String(damper.top.name)
		candidates.append(damper.body)
		candidates.append(damper.rod)
	var axle: Node3D = v.nodes.front_axle
	var rest := axle.transform
	var hits := 0
	for compression in [0.0,.06]:
		axle.transform=rest
		axle.position.y+=compression
		for angle in [-.45,0,.45]:
			v.pose('steer_left',Vector3.UP,angle)
			v.pose('steer_right',Vector3.UP,angle)
			v.gear_visual.update_pose()
			for side in ['left','right']:
				var wheel: Node3D = v.nodes['front_'+side+'_wheel']
				for mesh in candidates:
					var count := 0
					for point in mesh.mesh.get_faces():
						var p: Vector3 = wheel.to_local(mesh.to_global(point))
						var r := Vector2(p.y,p.z).length()
						var half_width := .094
						if r>.305: half_width=lerpf(.094,.064,clampf((r-.305)/.046,0,1))
						if r>.351: half_width=.064
						if r>.225 and r<.356 and absf(p.x)<half_width-.002:count+=1
					if count:
						hits+=count
						print('TYRE_RUB side=',side,' angle=',angle,' bump=',compression,' part=',mesh.name,' vertices=',count)
	print('TYRE_SWEEP_HITS ',hits)
	scene.finish(0 if hits==0 else 1)
