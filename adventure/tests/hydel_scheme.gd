extends "res://adventure/tests/occupant_integration.gd"

func run():
	game=load("res://adventure/adventure.tscn").instantiate()
	root.add_child(game)
	if not await wait_for(func():return game.adventure_ready,110):
		game.finish(1)
		return
	var life=game.scenery.life
	var valley=game.world_extension.valley
	var terrain=preload("res://scripts/test_world.gd")
	var minimum:=INF
	for point in valley.pole_points:
		minimum=minf(minimum,terrain.road_clearance(point.x,point.y))
	check(minimum>=1.25,"All %d electrical supports clear the road edge (minimum %.2f m)" % [valley.pole_points.size(),minimum])
	var field=game.world_extension.field
	life.release_mode=1
	life.storage=10000.
	life.feeder_on=true
	var before:float=life.paddy_depth[4]
	field.rain_runoff(.1,0.)
	check(life.output_kw>0. and life.pump_flow>0. and life.paddy_depth[4]>before,"Generation and field delivery")
	valley.operate("station-switch")
	field.rain_runoff(.1,0.)
	check(life.pump_flow==0. and life.release_flow>0.,"Gravity delivery during feeder isolation")
	valley.operate("irrigation-release")
	field.rain_runoff(.1,0.)
	check(life.release_flow==0.,"Closed irrigation regulator")
	life.storage=24000.
	life.dispatch_water(1.,1.)
	check(life.storage<=24000. and life.spill_flow>0.,"Full reservoir spills monsoon inflow")
	var water=load("res://scripts/water_depth.gd")
	var profile:Dictionary=water.profiles[0]
	for z in [118.,155.,228.,275.,300.]:
		var row:Array=profile.sections[roundi((z-profile.start)/profile.step)]
		check(water.at((row[0]+row[1])*.5,z)>.5,"Submerged channel at "+str(z))
	game.finish(int(not failures.is_empty()))
