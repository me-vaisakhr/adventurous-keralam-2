extends "res://adventure/tests/occupant_integration.gd"

func press_interact() -> void:
	var event := InputEventKey.new()
	event.physical_keycode = KEY_E
	event.pressed = true
	game._input(event)
	event.pressed = false
	game._input(event)

func run() -> void:
	game = load("res://adventure/adventure.tscn").instantiate()
	root.add_child(game)
	if not await wait_for(func():return game.adventure_ready,90):
		game.finish(1)
		return
	var field = game.world_extension.field
	check((game.camera.cull_mask & field.get_node("SupplyCanal").layers)!=0,"Water is visible to the playable camera")
	game.scenery.life.days = 46.
	field.refresh()
	game.walker.settle(Vector3(.5,.08,16.),0.)
	check(game.ui_snapshot().prompt.begins_with("Inspect paddy"),"Growing rice offers a field prompt")
	press_interact()
	check("standing water" in game.ui_snapshot().notice,"E inspects a growing crop and reports its water depth")
	game.set_menu(true)
	game.request_action("find-water-lift")
	var station:Vector3 = game.water_lift.approach_point()
	check(Vector2(game.waypoint.x,game.waypoint.z).is_equal_approx(Vector2(station.x,station.z)) and not game.menu_open,"Service menu marks the wheel and returns to play")
	game.walker.settle(station,0.)
	check("Vellam theval" in game.ui_snapshot().prompt,"The bank offers the tread wheel")
	var before:Array = game.scenery.life.paddy_depth.duplicate()
	press_interact()
	check(game.water_lift.active,"E at the intake begins manual irrigation")
	var lift=game.water_lift
	check(await wait_for(func():return lift.phase=="tread",12),"Operator reaches the wheel")
	var planted:={"l":0,"r":0}
	var worst_error:=0.
	var until_angle:float=lift.angle+lift.STROKE_ARC
	while lift.phase=="tread" and lift.angle<until_angle:
		for side in planted:
			var lateral:=1. if side=="l" else -1.
			if lift.tread_sample(lateral).z>.0001:continue
			var ball:Vector3=lift.to_local(game.person.world_point("ball_"+String(side)))
			var distance:=INF
			for board in 12:
				var angle:float=lift.rotor.rotation.x+board*lift.PITCH
				var pad:=Basis(Vector3.RIGHT,angle+lift.TREAD_TILT)
				var surface:Vector3=lift.AXLE+Basis(Vector3.RIGHT,angle).y*lift.RADIUS+Vector3.RIGHT*lateral*.14+pad.y*(.013+.018*game.person.body_scale.y)
				distance=minf(distance,ball.distance_to(surface))
			worst_error=maxf(worst_error,distance)
			planted[side]+=1
		await process_frame
	check(planted.l>0 and planted.r>0 and worst_error<.025,"Both forefeet follow actual cleats through the loaded stroke (%.1f mm)"%(worst_error*1000.))
	check(await wait_for(func():return not game.water_lift.active,18),"Operator steps down after treading")
	var watered := false
	for i in range(4,before.size()):
		if game.scenery.life.paddy_depth[i] > before[i]+.000001:watered=true
	check(watered,"Treading increases water depth in the western fields")
	check(not game.walker.locked,"Player regains ground controls")
	# An interrupted climb must unwind its support contacts before unlocking.
	game.walker.settle(station,game.water_lift.global_rotation.y)
	press_interact()
	await create_timer(.85).timeout
	var before_stop:Vector3=game.walker.global_position
	press_interact()
	check(before_stop.distance_to(game.walker.global_position)<.03,"Requesting a dismount does not snap the root")
	check(await wait_for(func():return not game.water_lift.active,12),"An interrupted mount returns to the bank")
	check(not game.walker.locked and game.walker.global_position.distance_to(station)<1.5,"Ground controls resume at the ladder")
	game.walker.settle(Vector3(.5,.08,16.),0.)
	var previous_ripple:int=field.ring_slot
	game.held_keys[KEY_W]=true
	var rippled:=await wait_for(func():return field.ring_slot!=previous_ripple,3.)
	game.held_keys.erase(KEY_W)
	check(rippled,"A walking footfall disturbs the flooded bed")
	# Cross from the east bank toward deeper water using the actual walker.
	game.camera_rig.yaw=0.
	game.walker.settle(Vector3(-25.7,.24,42.),0.)
	game.held_keys[KEY_A]=true
	game.held_keys[KEY_SHIFT]=true
	check(await wait_for(func():return game.walker.water_warning,6.),"Deep water stops the walker on the near side")
	check(game.walker.position.y<-.12 and game.walker.position.x> -28.6,"Wading feet descend below the water surface")
	game.held_keys.clear()
	game.held_keys[KEY_D]=true
	check(await wait_for(func():return game.walker.position.x> -25.75 and game.walker.position.y>-.06,5.),"The submerged bank allows a return to dry land")
	game.held_keys.clear()
	game.finish(int(not failures.is_empty()))
