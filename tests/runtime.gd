extends SceneTree
var scene: Node
var failures: Array[String] = []
func check(ok: bool,words: String) -> void:
	print('PASS: ' if ok else 'FAIL: ',words)
	if not ok: failures.append(words)
func key(code: Key,down: bool = true) -> void:
	var e := InputEventKey.new()
	e.keycode = code
	e.physical_keycode = code
	e.pressed = down
	Input.parse_input_event(e)
func tap(code: Key) -> void:
	key(code)
	await process_frame
	key(code,false)
func _initialize() -> void: call_deferred('run')
func run() -> void:
	scene = (load('res://main.tscn') as PackedScene).instantiate()
	root.add_child(scene)
	if root.has_method('grab_focus'): root.call('grab_focus')
	var ready_deadline := Time.get_ticks_msec()+15000
	while scene.state.is_empty() and Time.get_ticks_msec()<ready_deadline:await process_frame
	if scene.state.is_empty():
		push_error('Simulation did not become ready')
		scene.finish(1)
		return
	await process_frame
	check(scene.connected and not scene.state.is_empty(),'new Jeep connects to its own mechanical simulation')
	scene.notification(Node.NOTIFICATION_WM_WINDOW_FOCUS_IN)
	key(KEY_C)
	await create_timer(8.2).timeout
	key(KEY_C,false)
	key(KEY_K)
	await create_timer(2).timeout
	key(KEY_K,false)
	check(scene.state.jeep.engine=='running','manual keyboard cold start catches')
	await tap(KEY_E)
	key(KEY_W)
	await create_timer(2).timeout
	check(scene.state.jeep.speed>.5,'keyboard throttle moves the new Jeep')
	check(scene.jeep.exhaust.emitting and scene.jeep.exhaust.amount_ratio>.18,'side exhaust emits under engine load')
	check(absf(scene.jeep.dial.odometer-88213.6-float(scene.state.jeep.odometer)/1000)<.0001,'dashboard odometer follows travelled metres in kilometres')
	check(not scene.jeep.nodes.accelerator.transform.is_equal_approx(scene.jeep.rests.accelerator),'accelerator articulates with throttle')
	var heading := float(scene.state.jeep.heading)
	key(KEY_A)
	await create_timer(1.1).timeout
	check(float(scene.state.jeep.heading)>heading+.03,'A changes the actual trajectory left')
	var expected := Vector3(cos(scene.state.jeep.heading),0,-sin(scene.state.jeep.heading))
	check((-scene.jeep.basis.z).dot(expected)>.999,'visible body follows its real trajectory')
	check(not scene.jeep.nodes.steering_wheel.transform.is_equal_approx(scene.jeep.rests.steering_wheel),'steering wheel moves on its authored pivot')
	check(not scene.jeep.nodes.front_left_wheel.transform.is_equal_approx(scene.jeep.rests.front_left_wheel),'deep-tread road wheel spins')
	heading = scene.state.jeep.heading
	key(KEY_A,false)
	key(KEY_D)
	await create_timer(1.6).timeout
	check(float(scene.state.jeep.heading)<heading-.03,'D changes the actual trajectory right')
	key(KEY_D,false)
	key(KEY_W,false)
	key(KEY_S)
	await create_timer(3).timeout
	key(KEY_S,false)
	check(absf(scene.state.jeep.speed)<.3,'brakes stop the Jeep')
	await tap(KEY_I)
	await create_timer(.3).timeout
	await tap(KEY_F)
	await tap(KEY_F1)
	await tap(KEY_F3)
	await tap(KEY_G)
	await create_timer(1).timeout
	check(scene.state.bonnet and scene.state.doorLeft and scene.state.doorRight and scene.state.tailgate,'bonnet, two doors and tailgate respond independently')
	check(not scene.jeep.nodes.bonnet.transform.is_equal_approx(scene.jeep.rests.bonnet),'bonnet lifts on its rear hinge')
	check(not scene.jeep.nodes.door_right.transform.is_equal_approx(scene.jeep.rests.door_right),'framed soft door swings on the forward post')
	await create_timer(.3).timeout
	check(scene.jeep.nodes.curtain_left.visible and not scene.jeep.nodes.curtain_roll_left.visible,'padutha can be let down with clear windows')
	for child in scene.jeep.nodes.curtain_left.get_children():
		if child is MeshInstance3D: check(child.is_visible_in_tree(),'lowered padutha exported mesh is visible')
	await tap(KEY_U)
	await create_timer(.3).timeout
	check(not scene.jeep.nodes.curtain_left.visible and scene.jeep.nodes.curtain_roll_left.visible,'padutha rolls up into the strapped bundle')
	scene.body_action('battery')
	await create_timer(.4).timeout
	check(not scene.state.batteryConnected and not scene.jeep.battery_was_connected,'battery circuit and loose cable respond together')
	scene.body_action('battery')
	await create_timer(.4).timeout
	check(scene.state.batteryConnected and scene.jeep.battery_was_connected,'reconnecting battery restores the circuit and cable')
	check(scene.jeep.gear_visual.packs.size()==4 and scene.jeep.gear_visual.dampers.size()==4,'four live leaf packs and telescopic shocks exist')
	check(scene.jeep.gear_visual.packs[0].mesh.mesh.get_surface_count()>0,'suspension draws its attachment-driven geometry')
	scene.begin_start()
	await create_timer(9).timeout
	check(scene.state.jeep.engine=='running' and not scene.auto_start,'assisted starting finishes and returns control')
	print('RUNTIME_FAILURES ',failures)
	print('RUNTIME_FPS ',Performance.get_monitor(Performance.TIME_FPS))
	scene.finish(0 if failures.is_empty() else 1)
