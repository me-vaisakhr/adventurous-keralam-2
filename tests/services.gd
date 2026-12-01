extends SceneTree
func _initialize() -> void: call_deferred('run')
func run() -> void:
	var scene := (load('res://main.tscn') as PackedScene).instantiate()
	root.add_child(scene)
	var ready_deadline := Time.get_ticks_msec()+15000
	while scene.state.is_empty() and Time.get_ticks_msec()<ready_deadline:await process_frame
	if scene.state.is_empty():
		scene.finish(1)
		return
	await process_frame
	var rest: Transform3D = scene.jeep.nodes.fuel_cap.transform
	scene.body_action('fuel-cap')
	await create_timer(1).timeout
	var opened: bool = scene.state.fuelCap and not scene.jeep.nodes.fuel_cap.transform.is_equal_approx(rest)
	var tip: Node3D = scene.jeep.nodes.exhaust_tip
	var rear: Node3D = scene.jeep.nodes.rear_axle
	var side: bool = tip.position.x > .75 and tip.position.z < rear.position.z-.45
	var particles: bool = scene.jeep.exhaust.process_material.direction.is_equal_approx(Vector3.RIGHT)
	print('SERVICE_CHECK cap=',opened,' side_outlet=',side,' side_puffs=',particles)
	if not (opened and side and particles): push_error('Fuel cap or side exhaust verification failed')
	scene.finish(0 if opened and side and particles else 1)
