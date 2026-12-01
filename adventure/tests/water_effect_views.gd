extends "res://adventure/tests/occupant_integration.gd"

func capture(label:String)->void:
	await RenderingServer.frame_post_draw
	var path:=OS.get_environment("AK_WATER_OUTPUT").path_join(label+".png")
	check(root.get_texture().get_image().save_png(path)==OK,"Save "+label)

func key(code:Key)->void:
	var e:=InputEventKey.new();e.physical_keycode=code;e.pressed=true;game._input(e)

func run()->void:
	game=load("res://adventure/adventure.tscn").instantiate();root.add_child(game)
	if not await wait_for(func():return game.adventure_ready,90):game.finish(1);return
	var home=game.scenery.homes[0]
	var well=home.toolshed
	game.walker.settle(well.points.well+Vector3(1.,0,.7),0.)
	game.camera_rig.initialized=false
	var amount:float=well.pot_level
	home.use_fixture("home-0-well",game.walker.position,game.walker)
	await wait_for(func():return well.well_phase>.45,4.)
	key(KEY_ESCAPE)
	await process_frame
	check(not well.busy.get("well",false) and is_equal_approx(well.pot_level,amount),"Cancel from the player camera before first pour")
	game.walker.settle(well.points.well+Vector3(1.,0,.7),0.)
	home.use_fixture("home-0-well",game.walker.position,game.walker)
	if not await wait_for(func():return well.well_phase>3.42,12.):game.finish(1);return
	await capture("well-player")
	key(KEY_V)
	await create_timer(.15).timeout
	await capture("well-closeup")
	check(well.close_view and game.camera.position.distance_to(well.pot_site)<2.4,"Close-up frames the same bucket action")
	key(KEY_E)
	await create_timer(.12).timeout
	check(game.walker.drawing_well==null and not game.walker.locked and well.water_fx.live_count()==0,"Skip releases player, camera and effect")
	check(is_equal_approx(well.pot_level,minf(1.,amount+well.BUCKET_SHARE)),"Final quantity survives return to player view")
	await capture("well-return")
	game.finish(int(not failures.is_empty()))
