extends SceneTree
## Exercise the actual flower geometry, landings and persisted village calendar.
const Meadow=preload("res://scripts/village_meadow.gd")
const Gardens=preload("res://scripts/household_gardens.gd")
const Foodweb=preload("res://scripts/garden_foodweb.gd")
const Life=preload("res://scripts/village_life.gd")
class HUD:
	func is_map_open()->bool:return false
class Host extends Node3D:
	var focused:=true
	var menu_open:=false
	var adventure_hud:=HUD.new()
	var sound={"muted":false}
	var camera:=Camera3D.new()
	var scenery={"life":Life.new()}
	var weather={"rain":0.}
	var adventure_ready:=false
class Weather:
	var rain:=0.
	func hour(day:float)->float:return fposmod(day*24.+16.,24.)
var failures:=0
func check(ok:bool,label:String)->void:
	if not ok:
		failures+=1
		push_error(label)
func _initialize():call_deferred("run")
func run():
	var g:=Host.new()
	g.weather=Weather.new()
	root.add_child(g)
	g.add_child(g.camera)
	var meadow:=Meadow.new()
	meadow.name="VillageMeadow"
	g.add_child(meadow)
	meadow.setup(g)
	var gardens:=Gardens.new()
	g.add_child(gardens)
	gardens.setup(g)
	var web:=Foodweb.new()
	g.add_child(web)
	web.setup(g,gardens)
	var fruit_sites:=get_nodes_in_group("garden_fruit")
	if fruit_sites.is_empty():
		push_error("Missing fruiting flower perches")
		quit(1)
		return
	var site:Node3D=fruit_sites[0]
	var flower_index:int=site.get_meta("flower_index")
	var plot:Dictionary=meadow.patches.filter(func(p):return p.get("slot",-1)==site.get_meta("slot"))[0]
	var visitor:Dictionary=plot.visitors[0]
	visitor.flying=true
	visitor.start=visitor.actor.position
	visitor.index=flower_index
	visitor.time=visitor.duration
	meadow.advance_visitor(visitor,plot.blooms,.03)
	check(visitor.actor.position.distance_to(plot.blooms[flower_index])<.001,"visitor landed on exact bloom")
	web._process(0.)
	check(not site.get_meta("fruit_available"),"newly visited flower is unripe")
	var life=g.scenery.life
	life.days+=6.
	web._process(0.)
	check(site.get_meta("fruit_available"),"visited cluster ripened")
	check(not (fruit_sites[1] as Node3D).get_meta("fruit_available"),"unvisited cluster did not set fruit")
	check(web.call("take_fruit",site) and not web.call("take_fruit",site),"exclusive harvest")
	var temporary:=FileAccess.create_temp(FileAccess.WRITE,"garden-resource-test","cfg")
	var path:=temporary.get_path_absolute()
	temporary.close()
	life.store(path)
	var restored:=Life.new()
	restored.restore(path)
	check(is_equal_approx(restored.days,life.days),"village calendar restored from real save")
	g.scenery.life=restored
	web.free()
	web=Foodweb.new()
	g.add_child(web)
	web.setup(g,gardens)
	site=get_nodes_in_group("garden_fruit")[0]
	check(not site.get_meta("fruit_available"),"harvest persists")
	var history:Dictionary=restored.plant_changes["garden_flowers_%d"%int(site.get_meta("slot"))][str(flower_index)]
	check(history.visits==1 and history.harvested,"individual visit and harvest state survived real reload")
	var litter:Node3D=get_nodes_in_group("garden_litter")[0]
	g.weather.rain=.8
	web._process(0.)
	check(web.take_worm(litter) and not web.take_worm(litter),"worm can be taken only once")
	var before:float=litter.get_meta("litter_mass")
	restored.days+=2.
	web._process(0.)
	check(not is_equal_approx(before,litter.get_meta("litter_mass")),"leaf litter changes with calendar")
	check(litter.get_meta("decomposed_mass")>0. and litter.get_meta("worms_available"),"decay supports recovering worm forage")
	var mass:float=litter.get_meta("litter_mass")
	var decomposed:float=litter.get_meta("decomposed_mass")
	restored.store(path)
	var snapshot:=Life.new()
	snapshot.restore(path)
	g.scenery.life=snapshot
	web.free()
	web=Foodweb.new()
	g.add_child(web)
	web.setup(g,gardens)
	litter=get_nodes_in_group("garden_litter")[0]
	check(is_equal_approx(mass,litter.get_meta("litter_mass")) and is_equal_approx(decomposed,litter.get_meta("decomposed_mass")),"leaf and humus stocks survive reload")
	var calls:Dictionary=meadow.patches.back()
	for candidate in meadow.patches:
		if candidate.has("chorus"):calls=candidate;break
	check(calls.has("chorus"),"evening chorus belongs to a meadow")
	g.adventure_ready=true
	g.camera.position=calls.center
	# 10/12 days near midday have a sparse flowering cohort in this clearing.
	var found_change:=false
	for d in 12:
		snapshot.days=60.+d+20./24.
		snapshot.plant_changes.erase("meadow_weather")
		g.weather.rain=0.
		meadow._process(.02)
		var dry:int=calls.active_visitors
		var dry_heads:int=calls.open_heads.size()
		g.weather.rain=.9
		meadow._process(.02)
		check(calls.active_visitors==0,"heavy rain interrupts flower visits")
		g.weather.rain=0.
		meadow._process(.02)
		if calls.active_visitors>dry or calls.open_heads.size()>dry_heads:found_change=true
	check(found_change,"recent rain changes bloom or visitor abundance after rain clears")
	snapshot.days=70.+4./24.
	calls.call_in=0.
	meadow._process(.02)
	check(calls.active_visitors==0 and calls.voice.playing and calls.chorus.playing,"dusk brings local crickets while visitors rest")
	check(calls.voice.global_position.distance_to(calls.cricket.global_position)<.01 and calls.chorus.global_position.distance_to(calls.cricket.global_position)<.01,"both calls originate in occupied cricket habitat")
	g.camera.position=Vector3(600,0,600)
	meadow._process(.02)
	check(not calls.chorus.playing and not calls.voice.playing,"distant habitat is quiet to this listener")
	g.adventure_ready=false
	DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	g.free()
	print("Garden-resource failures: ",failures)
	quit(1 if failures else 0)
