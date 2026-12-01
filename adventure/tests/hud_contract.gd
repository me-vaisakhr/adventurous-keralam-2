extends SceneTree

var failures: Array[String] = []
var chosen_actions: Array[String] = []
var resumes := 0
var quits := 0
var chosen_waypoints: Array[Vector3] = []

class SnapshotGame:
	extends Node
	var snapshot: Dictionary = {}
	func ui_snapshot() -> Dictionary:
		return snapshot

func check(value: bool, label: String) -> void:
	print(("PASS " if value else "FAIL ") + label)
	if not value:
		failures.append(label)

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	check(FileAccess.file_exists("res://adventure/hud.gd"), "adventure has a native HUD for person and jeep")
	if not failures.is_empty():
		quit(1)
		return
	var hud_script: Script = load("res://adventure/hud.gd")
	check(hud_script != null and hud_script.can_instantiate(), "HUD parses as a native Godot script")
	if not failures.is_empty():
		quit(1)
		return
	root.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED
	root.content_scale_size = Vector2i.ZERO
	root.size = Vector2i(1440, 900)
	var game := SnapshotGame.new()
	root.add_child(game)
	var hud: CanvasLayer = hud_script.new()
	root.add_child(hud)
	hud.connect("action_requested", func(action: String): chosen_actions.append(action))
	hud.connect("resume_requested", func(): resumes += 1)
	hud.connect("quit_requested", func(): quits += 1)
	hud.connect("waypoint_requested", func(point: Vector3): chosen_waypoints.append(point))
	hud.setup(game)
	hud.refresh(game, 0.016)
	await process_frame
	check(hud.find_child("ContextPrompt", true, false) != null, "empty snapshot still provides a usable context prompt")
	var instruments: Control = hud.find_child("DrivingInstruments", true, false)
	var pause: Control = hud.find_child("PauseMenu", true, false)
	check(not instruments.visible, "walking keeps driving instruments out of view")
	check(not pause.visible, "service menu starts closed")
	check(hud.has_method("is_map_open") and hud.has_method("close_map"), "game can inspect and close map input ownership")
	game.snapshot = {"mode": "On foot", "action_hint": "Q · next action    Tab · service"}
	hud.refresh(game, 0.016)
	var context: Control = hud.find_child("ContextPrompt", true, false)
	check(visible_text(context).count("Q") == 1, "game-supplied foot hints never duplicate the Q binding")
	for mode_name: String in ["Driving", "Entering jeep", "Leaving jeep", "Inspecting"]:
		game.snapshot = {"mode": mode_name, "action_hint": "I · ignition   Space · brake"}
		hud.refresh(game, 0.016)
		check(not "Q" in visible_text(context), "%s context never mislabels Q as a nearby action" % mode_name)
	await verify_integrated_minimap(hud, game)
	game.snapshot = {
		"mode": "On foot", "prompt": "Enter the jeep", "action_hint": "Driver door",
		"location": "Kuttanad village", "objective": "Take the estate road home", "objective_distance": 147.0,
		"player_position": Vector3(-7, 0, 3), "jeep_position": Vector3.ZERO,
		"nearby_actions": [{"id": "enter", "label": "Enter jeep", "enabled": true},
			{"id": "repair", "label": "Repair running gear", "enabled": false, "reason": "Stop the engine first"}],
		"menu_open": true
	}
	hud.refresh(game, 0.016)
	await process_frame
	check(pause.visible, "snapshot opens the service overlay")
	check("Enter the jeep" in visible_text(hud), "context uses the actual nearby interaction")
	check("Kuttanad village" in visible_text(hud), "location is supplied by the game")
	check("147 m" in visible_text(hud), "objective exposes distance in readable metres")
	var enter := action_button(hud, "enter")
	var repair := action_button(hud, "repair")
	check(enter != null and not enter.disabled, "nearby available action is operable")
	check(repair != null and repair.disabled, "unsafe service action stays disabled")
	check("Stop the engine first" in visible_text(hud), "disabled service action explains its constraint")
	await capture("/tmp/adventure-hud-pause.png")
	enter.pressed.emit()
	check(chosen_actions == ["enter"], "service action sends its stable game action id")
	hud.refresh(game, 0.016)
	check(action_button(hud, "enter") == enter, "unchanged snapshots retain action controls and keyboard focus")
	for jitter in [0.001, 0.003, -0.002]:
		game.snapshot.nearby_actions[0]["distance"] = 1.0 + jitter
		hud.refresh(game, 0.016)
	check(action_button(hud, "enter") == enter, "suspension distance jitter cannot replace a pressed service button")
	var resume: Button = hud.find_child("ResumeButton", true, false)
	var quit_button: Button = hud.find_child("QuitButton", true, false)
	resume.pressed.emit()
	quit_button.pressed.emit()
	check(resumes == 1 and quits == 1, "pause navigation is routed through game signals")
	game.snapshot.merge({"mode": "Driving", "menu_open": false, "speed_kmh": 24.6, "gear": "3",
		"rpm": 1850.0, "engine": true, "fuel": 0.55, "parking": false, "wet": true}, true)
	hud.refresh(game, 0.016)
	await process_frame
	check(instruments.visible and not pause.visible, "seated driving exposes instruments and closes service overlay")
	check("25" in visible_text(instruments) and "km/h" in visible_text(instruments), "speed is rounded and paired with its unit")
	check("1,850" in visible_text(instruments), "native instrument cluster includes engine revs")
	for engine_case: Array in [[false, "ENGINE OFF"], [true, "RUNNING"], ["stopped", "ENGINE OFF"],
		["running", "RUNNING"], ["cranking", "CRANKING"], ["seized", "ENGINE SEIZED"]]:
		game.snapshot["engine"] = engine_case[0]
		hud.refresh(game, 0.016)
		check(engine_case[1] in visible_text(instruments), "engine %s is reported honestly as %s" % [str(engine_case[0]), engine_case[1]])
	game.snapshot.merge({"engine": "stopped", "ignition": "heat", "glow": 0.43}, true)
	hud.refresh(game, 0.016)
	check("PREHEATING 43%" in visible_text(instruments), "diesel preheat progress follows the supplied glow state")
	game.snapshot["ignition"] = "start"
	hud.refresh(game, 0.016)
	check("CRANKING" in visible_text(instruments), "starter ignition is visible before engine state settles")
	game.snapshot.merge({"engine": "running", "ignition": "off"}, true)
	hud.refresh(game, 0.016)
	await capture("/tmp/adventure-hud-driving.png")
	game.snapshot["nearby_actions"] = [{"id": "exit", "label": "Leave jeep", "enabled": false, "reason": "Stop before leaving"}]
	game.snapshot["menu_open"] = true
	hud.refresh(game, 0.016)
	check(action_button(hud, "enter") == null and action_button(hud, "exit") != null, "service list follows changing proximity and mode")
	game.snapshot["menu_open"] = false
	hud.refresh(game, 0.016)
	var many_actions: Array = []
	for index in 40:
		many_actions.append({"id": "service_%d" % index, "label": "Inspect component %d" % index, "enabled": true})
	game.snapshot["nearby_actions"] = many_actions
	game.snapshot["menu_open"] = true
	hud.refresh(game, 0.016)
	await process_frame
	await process_frame
	var action_scroll: ScrollContainer = hud.find_child("NearbyActions", true, false)
	check(action_button(hud, "service_39") != null and action_scroll.get_v_scroll_bar().max_value > action_scroll.size.y,
		"long proximity lists retain every action in an operable native scroll view")
	game.snapshot["menu_open"] = false
	hud.refresh(game, 0.016)
	hud.toggle_map()
	await process_frame
	var expanded: Control = hud.find_child("ExpandedMap", true, false)
	check(expanded.visible, "map command opens a full route view")
	if hud.has_method("is_map_open"):
		check(hud.is_map_open(), "open map reports gameplay input ownership")
	await capture("/tmp/adventure-hud-map.png")
	var route: Control = hud.find_child("ExpandedRoutes", true, false)
	var click := InputEventMouseButton.new()
	click.button_index = MOUSE_BUTTON_LEFT
	click.pressed = true
	click.position = route.size * 0.5
	route.gui_input.emit(click)
	check(chosen_waypoints.size() == 1 and chosen_waypoints[0].distance_to(Vector3(80, 0, 32.5)) < 0.1,
		"map click translates the route centre into world coordinates")
	hud.toggle_map()
	check(not expanded.visible, "map command also closes the route view")
	if hud.has_method("close_map") and hud.has_method("is_map_open"):
		hud.toggle_map()
		hud.close_map()
		hud.close_map()
		check(not expanded.visible and not hud.is_map_open(), "closing the map is explicit and idempotent")
	for resolution in [Vector2i(1440, 900), Vector2i(960, 600)]:
		root.size = resolution
		await process_frame
		await process_frame
		var viewport_rect := Rect2(Vector2.ZERO, Vector2(resolution))
		for control_name in ["DrivingInstruments", "ContextPrompt", "MiniMap"]:
			var control: Control = hud.find_child(control_name, true, false)
			check(viewport_rect.encloses(control.get_global_rect()), "%s stays on screen at %s" % [control_name, resolution])
		game.snapshot["menu_open"] = true
		hud.refresh(game, 0.016)
		await process_frame
		var service_panel: Control = hud.find_child("ServicePanel", true, false)
		check(viewport_rect.encloses(service_panel.get_global_rect()), "pause controls fit the %s viewport" % resolution)
		if resolution.x == 960:
			await capture("/tmp/adventure-hud-pause-compact.png")
		game.snapshot["menu_open"] = false
		hud.refresh(game, 0.016)
	game.snapshot = {}
	hud.refresh(game, 0.016)
	check(not instruments.visible and not pause.visible, "missing snapshot values reset transient states safely")
	hud.queue_free()
	game.queue_free()
	await process_frame
	print("ADVENTURE_HUD_FAILURES ", failures)
	quit(0 if failures.is_empty() else 1)

func verify_integrated_minimap(hud: CanvasLayer, game: SnapshotGame) -> void:
	# Keep the real project stretch settings: the former resize tests disabled
	# them and only checked the VBox, not the actual rendered route control.
	root.content_scale_mode = Window.CONTENT_SCALE_MODE_CANVAS_ITEMS
	root.content_scale_size = Vector2i(1440, 900)
	game.snapshot = {"mode": "On foot", "prompt": "Drive the jeep",
		"action_hint": "Q · next action    Tab · service", "location": "Estate motor works",
		"objective": "Collect tea at Kurinji depot · open the rear and load", "objective_distance": 25.0,
		"notice": "The road home · approach the driver door and press E", "connected": false,
		"player_position": Vector3(-7, 0, 3), "jeep_position": Vector3.ZERO, "waypoint": Vector3(-25, 0, 0)}
	for resolution in [Vector2i(1440, 900), Vector2i(960, 600)]:
		root.size = resolution
		for frame in 8:
			hud.refresh(game, 0.016)
			await process_frame
		var route: Control = hud.find_child("MiniRoutes", true, false)
		var map_box: Control = hud.find_child("MiniMap", true, false)
		var actual: Rect2 = root.get_final_transform() * route.get_global_rect()
		var margin := 32.0 if resolution.x == 1440 else 16.0
		var safe_rect := Rect2(Vector2.ONE * margin, Vector2(resolution) - Vector2.ONE * margin * 2)
		print("INTEGRATED_MINIMAP ", resolution, " logical ", route.get_global_rect(), " rendered ", actual)
		check(safe_rect.grow(0.1).encloses(actual), "integrated objective and hints preserve rendered minimap margins at %s" % resolution)
		check(map_box.get_global_rect().encloses(route.get_global_rect()), "minimap route remains inside its native container at %s" % resolution)
		await capture("/tmp/adventure-hud-integrated-text-%d.png" % resolution.x)
	root.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED
	root.content_scale_size = Vector2i.ZERO
	root.size = Vector2i(1440, 900)
	await process_frame

func capture(path: String) -> void:
	if not "--capture" in OS.get_cmdline_user_args() or DisplayServer.get_name() == "headless":
		return
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(path)

func action_button(node: Node, action: String) -> Button:
	for child in node.get_children():
		if child is Button and child.get_meta("action_id", "") == action:
			return child
		var nested := action_button(child, action)
		if nested != null:
			return nested
	return null

func visible_text(node: Node) -> String:
	if node is Control and not node.is_visible_in_tree():
		return ""
	var result := ""
	if node is Label or node is Button:
		result += node.text + "\n"
	for child in node.get_children():
		result += visible_text(child)
	return result
