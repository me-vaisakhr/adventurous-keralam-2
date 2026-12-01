extends SceneTree
func _initialize() -> void:call_deferred('run')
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
	var state: Dictionary = scene.state.duplicate(true)
	var present: bool = v.light_materials.has('parking_front_left') and v.light_materials.has('parking_front_right')
	if not present:
		print('ELECTRICS_CHECK parking_materials=false')
		scene.finish(1)
		return
	state.controls.key='on';state.indicator='left';state.lights=false;state.batteryConnected=true;state.jeep.charge=40
	v.elapsed=1.0/6;v.update_lamps(state)
	var selected: bool = v.light_materials.indicator_front_left.emission_energy_multiplier>1 and v.light_materials.indicator_front_right.emission_energy_multiplier==0
	v.elapsed=.5;v.update_lamps(state)
	var blinks: bool = v.light_materials.indicator_front_left.emission_energy_multiplier==0
	state.lights=true;v.update_lamps(state)
	var parking: bool = v.light_materials.parking_front_left.emission_energy_multiplier>0 and v.light_materials.parking_front_right.emission_energy_multiplier>0
	state.batteryConnected=false;state.controls.brake=1;v.update_lamps(state)
	var isolated := true
	for m in v.light_materials.values():isolated=isolated and m.emission_energy_multiplier==0
	v.wiper_phase=.3
	var phase: float=v.wiper_phase
	v.apply_state(state,.1,scene.scenery)
	var motor_isolated: bool=is_equal_approx(v.wiper_phase,phase)
	print('WIPER_POWER_ISOLATED ',motor_isolated)
	isolated=isolated and motor_isolated
	print('ELECTRICS_CHECK selected=',selected,' blinks=',blinks,' parking=',parking,' battery_isolation=',isolated)
	scene.finish(0 if selected and blinks and parking and isolated else 1)
