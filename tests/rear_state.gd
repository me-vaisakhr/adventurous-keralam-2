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
	var v: Node3D = scene.jeep
	var before: bool = v.nodes.curtain_rear.visible and not v.nodes.curtain_roll_rear.visible
	var lamps := []
	for side in ['left','right']:
		if not v.nodes.has('tail_lamp_'+side) or not v.nodes.has('rear_corner_'+side):
			push_error('Missing independently supported rear lamp/corner assembly')
			scene.finish(1)
			return
		lamps.append(v.nodes.body.to_local(v.nodes['tail_lamp_'+side].global_position))
	scene.body_action('tailgate')
	await create_timer(1).timeout
	var independent: bool = before and v.nodes.curtain_rear.visible and not v.nodes.curtain_roll_rear.visible
	var fixed := true
	for i in range(2):
		var side: String = ['left','right'][i]
		fixed = fixed and lamps[i].is_equal_approx(v.nodes.body.to_local(v.nodes['tail_lamp_'+side].global_position))
	scene.body_action('rear-curtain')
	await create_timer(.4).timeout
	var manual: bool = scene.state.tailgate and v.nodes.curtain_left.visible and v.nodes.curtain_roll_rear.visible and not v.nodes.curtain_rear.visible
	var surround: bool = v.nodes.has('rear_canvas_surround') and v.nodes.rear_canvas_surround.is_visible_in_tree()
	v.update_top('off',true)
	surround = surround and not v.nodes.rear_canvas_surround.is_visible_in_tree() if surround else false
	v.update_top('full',true)
	surround = surround and v.nodes.rear_canvas_surround.is_visible_in_tree() if surround else false
	manual = manual and surround
	print('REAR_SURROUND fitted_when_rolled_and_hidden_when_roof_removed=',surround)
	var clearance := INF
	for end in ['front','rear']:
		var axle: Node3D = v.nodes[end+'_axle']
		for mesh in axle.find_children('*','MeshInstance3D',true,false):
			var at: Node = mesh
			var tyre := false
			while at!=axle:
				if String(at.name).ends_with('_wheel'): tyre = true
				at = at.get_parent()
			if tyre: continue
			for p in mesh.mesh.get_faces(): clearance = minf(clearance,mesh.to_global(p).y)
	var ground_ok: bool = clearance>=.19 and clearance<=.23
	print('REAR_CHECK independent=',independent,' fixed_lamps=',fixed,' manual_curtain=',manual)
	print('GROUND_CLEARANCE_METRES ',clearance)
	if not (independent and fixed and manual and ground_ok): push_error('Rear state, lamp mounting or axle clearance failed')
	scene.finish(0 if independent and fixed and manual and ground_ok else 1)
