extends SceneTree

class Weather:
	var current_hour := 12.
	var rain := 0.
	func hour(_days: float) -> float:
		return current_hour

class HUD:
	func is_map_open() -> bool:
		return false

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	if not ResourceLoader.exists("res://scripts/village_meadow.gd"):
		printerr("Village meadow is missing")
		quit(1)
		return
	var meadow = load("res://scripts/village_meadow.gd").new()
	root.add_child(meadow)
	meadow.setup(null)
	var ok: bool = meadow.patches.size() >= 3
	var world = load("res://scripts/test_world.gd")
	var largest_span := 0.0
	for patch in meadow.patches:
		ok = ok and patch.blooms.size() >= 8 and patch.visitors.size() == 3
		for head in patch.blooms:
			largest_span = maxf(largest_span,head.distance_to(patch.blooms[0]))
			ok = ok and world.road_clearance(head.x, head.z) > .3 and world.planting_space(head.x, head.z, .2)
		var visitor: Dictionary = patch.visitors[0]
		var initial: Vector3 = visitor.actor.position
		var flew := false
		var landed := false
		for step in 600:
			meadow.advance_visitor(visitor, patch.blooms, .025)
			if visitor.flying:
				flew = true
			elif flew and visitor.actor.position.distance_to(initial) > .05:
				landed = true
				break
		ok = ok and landed and patch.voice.stream.get_length() > .1
		ok = ok and patch.voice.position.distance_to(patch.cricket.position) < .05
	ok = ok and largest_span > 9.
	var camera := Camera3D.new()
	root.add_child(camera)
	var patch: Dictionary = meadow.patches[0]
	camera.position = patch.center
	var weather := Weather.new()
	meadow.game = {"camera": camera, "weather": weather, "sound":{"muted":false},
		"focused":true, "menu_open":false, "adventure_ready":true,
		"adventure_hud":HUD.new(), "scenery":{"life":{"days":0.}}}
	patch.call_in = 0.
	meadow._process(.02)
	ok = ok and patch.visitors[0].actor.visible and not patch.voice.playing
	weather.current_hour = 20.
	meadow._process(.02)
	ok = ok and not patch.visitors[0].actor.visible and patch.voice.playing
	patch.voice.stop()
	weather.rain = .9
	patch.call_in = 0.
	meadow._process(.02)
	ok = ok and not patch.voice.playing
	print("Meadow patches / bloom visits / spatial sources: ", meadow.patches.size(), " / ", ok)
	quit(0 if ok else 1)
