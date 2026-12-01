extends CanvasLayer
## Native adventure presentation. The game owns every gameplay action and key binding.
## Only pointer events on the map and buttons are handled here.

signal action_requested(action: String)
signal resume_requested
signal quit_requested
signal waypoint_requested(position: Vector3)
signal map_visibility_changed(is_open: bool)

const CREAM := Color("f3edda")
const MUTED := Color("b5bdb0")
const GOLD := Color("d2ad71")
const GREEN := Color("9bc4a7")
const INK := Color(0.035, 0.075, 0.065, 0.88)
static var _route_cache: Dictionary = {}

var villager_editor = preload("res://adventure/villager_editor.gd").new()
var _built := false
var _map_open := false
var _menu_open := false
var _last_action_hash := -1
var _screen: Control
var _title: VBoxContainer
var _place: VBoxContainer
var _location: Label
var _weather: Label
var _objective_card: PanelContainer
var _objective: Label
var _distance: Label
var _prompt_card: PanelContainer
var _prompt: Label
var _prompt_hint: Label
var _keycap: Label
var _mode: Label
var _notice: Label
var _connection: Label
var _instruments: PanelContainer
var _speed: Label
var _gear: Label
var _drive_mode: Label
var _engine: Label
var _ignition_message: Label
var _ignition_progress: ProgressBar
var _start_stop: Button
var _drive_hint: Label
var _range_buttons: Dictionary = {}
var _transfer_status: Label
var _transfer_buttons: Dictionary = {}
var _transfer_hint: Label
var _pointer_hint: Label
var _rpm: Label
var _fuel: Label
var _brake: Label
var _revs: ProgressBar
var _mini: VBoxContainer
var _mini_routes: RouteMap
var _map_overlay: Control
var _map_panel: Panel
var _map_routes: RouteMap
var _map_header: Label
var _map_legend: Label
var _map_close: Button
var _pause: Control
var _service_panel: PanelContainer
var _action_list: VBoxContainer
var _service_subtitle: Label
var _controls: Label
var _resume: Button
var _serif: SystemFont
var _sans: SystemFont


func setup(_game: Node = null) -> void:
	if _built:
		return
	_built = true
	layer = 20
	process_mode = Node.PROCESS_MODE_ALWAYS
	_serif = SystemFont.new()
	_serif.font_names = PackedStringArray(["Baskerville", "Georgia", "Times New Roman"])
	_sans = SystemFont.new()
	_sans.font_names = PackedStringArray(["Avenir Next", "Helvetica Neue", "Arial"])
	_screen = Control.new()
	_screen.name = "AdventureHUD"
	_screen.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_screen.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var hud_theme := Theme.new()
	hud_theme.default_font = _sans
	hud_theme.default_font_size = 16
	hud_theme.set_color("font_color", "Label", CREAM)
	hud_theme.set_color("font_shadow_color", "Label", Color(0.0, 0.02, 0.01, 0.75))
	hud_theme.set_constant("shadow_offset_y", "Label", 2)
	_screen.theme = hud_theme
	add_child(_screen)
	_build_heading()
	_build_objective()
	_build_prompt()
	_build_instruments()
	_build_maps()
	_build_service_menu()
	_pause.add_child(villager_editor)
	villager_editor.hide()
	villager_editor.dismissed.connect(close_villagers)
	_screen.resized.connect(_layout)
	_service_panel.minimum_size_changed.connect(_layout)
	_objective_card.minimum_size_changed.connect(_layout)
	_prompt_card.minimum_size_changed.connect(_layout)
	_instruments.minimum_size_changed.connect(_layout)
	_layout()
	refresh(_game, 0.0)


func refresh(game: Node, _dt: float) -> void:
	if not _built:
		setup(game)
		return
	var snapshot: Dictionary = {}
	if is_instance_valid(game) and game.has_method("ui_snapshot"):
		var result: Variant = game.call("ui_snapshot")
		if result is Dictionary:
			snapshot = result
	var mode := str(snapshot.get("mode", "On foot"))
	_mode.text = mode.to_upper()
	_location.text = str(snapshot.get("location", "Kuttanad · Kerala"))
	_weather.text = str(snapshot.get("weather_label","Monsoon season")) + "  /  " + str(snapshot.get("time", "LATE AFTERNOON"))
	_objective.text = str(snapshot.get("objective", "Find the jeep. Take the road home."))
	var distance := float(snapshot.get("objective_distance", -1.0))
	_distance.text = _format_distance(distance) + "  ·  " + str(snapshot.get("route_hint","FOLLOW THE ESTATE ROAD")) if distance >= 0.0 else "A JOURNEY THROUGH THE BACKWATERS"
	var prompt := str(snapshot.get("prompt", ""))
	if prompt.is_empty():
		prompt = str(snapshot.get("action_name", "Explore the village"))
	_prompt.text = prompt
	var hint := str(snapshot.get("action_hint", ""))
	if mode == "On foot" and hint.is_empty():
		hint += ("   ·   " if not hint.is_empty() else "") + "Q  Nearby action"
	_prompt_hint.text = hint
	_keycap.modulate = CREAM if snapshot.has("prompt") and not str(snapshot.get("prompt", "")).is_empty() else MUTED
	_notice.text = str(snapshot.get("notice", ""))
	_notice.visible = not _notice.text.is_empty()
	var tone := str(snapshot.get("notification_tone", "")).to_lower()
	_notice.modulate = GOLD if tone in ["warning", "error", "failed", "progress"] else GREEN if tone in ["success", "running"] else CREAM
	_connection.visible = not bool(snapshot.get("connected", true))
	_instruments.visible = mode == "Driving"
	var speed := absf(float(snapshot.get("speed_kmh", 0.0)))
	var signed_speed := float(snapshot.get("signed_speed_kmh", 0.0))
	var stopped := speed <= 0.72
	_speed.text = str(roundi(speed))
	_gear.text = str(snapshot.get("gear", "N"))
	var drive_mode := "MANUAL" if str(snapshot.get("drive_mode", "automatic")).to_lower() == "manual" else "AUTOMATIC"
	var drive_range := str(snapshot.get("drive_range", "R" if _gear.text == "R" else "D")).to_upper()
	if drive_range not in ["D", "N", "R"]:
		drive_range = "D"
	_drive_mode.text = drive_mode + "  ·  RANGE " + drive_range
	for range_name: String in _range_buttons:
		var range_button: Button = _range_buttons[range_name]
		range_button.set_pressed_no_signal(range_name == drive_range)
		var selector_direction_change := not stopped and ((range_name == "R" and drive_range != "R") or (range_name == "D" and drive_range == "R"))
		var rolling_against_range := snapshot.has("signed_speed_kmh") and ((range_name == "D" and signed_speed < -0.72) or (range_name == "R" and signed_speed > 0.72))
		range_button.disabled = selector_direction_change or rolling_against_range
		range_button.tooltip_text = "Stop before changing direction." if range_button.disabled else "D · forward" if range_name == "D" else "N · neutral" if range_name == "N" else "R · reverse; W backs up, S brakes"
	var default_drive_hint := "Automatic: W accelerates / S brakes.\nStop, then select R to reverse."
	if drive_mode == "MANUAL":
		default_drive_hint = "Manual: 1–4 gears · Shift clutch.\nStop before changing direction."
	if drive_range == "R":
		default_drive_hint = "R · W backs up / S brakes.\nStop and choose D for forward."
	elif drive_range == "N":
		default_drive_hint = "N · neutral. Select D for forward\nor stop and select R to reverse."
	_drive_hint.text = _snapshot_text(snapshot, "drive_hint", default_drive_hint)
	var transfer := str(snapshot.get("transfer", "2H")).to_upper()
	if transfer not in ["2H", "4H", "4L", "N"]:
		transfer = "2H"
	var hubs_locked := str(snapshot.get("hubs", "free")).to_lower() == "locked"
	_transfer_status.text = "TRANSFER " + transfer + "  ·  HUBS " + ("LOCKED" if hubs_locked else "FREE")
	_transfer_status.modulate = GOLD if transfer == "N" else GREEN if transfer != "2H" and hubs_locked else MUTED
	for transfer_name: String in _transfer_buttons:
		var transfer_button: Button = _transfer_buttons[transfer_name]
		transfer_button.set_pressed_no_signal(transfer_name == transfer)
		transfer_button.disabled = not stopped or (transfer_name != "2H" and not hubs_locked)
		transfer_button.tooltip_text = "Stop before changing transfer range." if not stopped else "Stop, get out and lock both front hubs." if transfer_name != "2H" and not hubs_locked else "2H · roads" if transfer_name == "2H" else "4H · loose or wet gravel and mud" if transfer_name == "4H" else "4L · slow steep ground or deep mud"
	var transfer_hint := _snapshot_text(snapshot, "transfer_hint", "2H road · 4H loose / wet gravel / mud\n4L slow steep / deep mud · stop + locked hubs")
	if transfer == "N":
		transfer_hint = "Transfer neutral · no drive.\nStop and select 2H, 4H or 4L.\n" + transfer_hint
	if not hubs_locked and not transfer_hint.to_lower().contains("lock both front hubs"):
		transfer_hint += "\nStop, get out and lock both front hubs."
	elif not stopped and not transfer_hint.to_lower().contains("stop"):
		transfer_hint += "\nStop before changing transfer range."
	_transfer_hint.text = transfer_hint
	_pointer_hint.text = _snapshot_text(snapshot, "pointer_hint", "Hold Alt for controls · Tab for service")
	var engine_value: Variant = snapshot.get("engine", false)
	var engine_state := "stopped"
	if engine_value is bool:
		engine_state = "running" if engine_value else "stopped"
	elif engine_value is String or engine_value is StringName:
		engine_state = str(engine_value).strip_edges().to_lower()
	var ignition := str(snapshot.get("ignition", "off")).to_lower()
	var ignition_stage := str(snapshot.get("ignition_stage", "")).to_lower()
	var starting := false
	var default_ignition_message := "I starts the diesel: glow plugs, then starter."
	_engine.modulate = MUTED
	match engine_state:
		"running":
			_engine.text = "RUNNING"
			_engine.modulate = GREEN
			default_ignition_message = "Diesel ready to drive."
		"seized":
			_engine.text = "ENGINE SEIZED"
			_engine.modulate = GOLD
			default_ignition_message = "Recover and repair at the workshop."
		_:
			if ignition_stage == "failed":
				_engine.text = "START FAILED"
				_engine.modulate = GOLD
				default_ignition_message = "Check fuel and battery; press I to retry."
			elif engine_state == "cranking" or ignition == "start" or ignition_stage == "cranking":
				_engine.text = "CRANKING"
				_engine.modulate = GOLD
				starting = true
				default_ignition_message = "Starter turning · wait for the diesel to catch."
			elif ignition == "heat" or ignition_stage in ["glow", "heat", "heating", "preheating"]:
				_engine.text = "PREHEATING %d%%" % roundi(clampf(float(snapshot.get("glow", 0.0)), 0.0, 1.0) * 100.0)
				_engine.modulate = GOLD
				starting = true
				default_ignition_message = "Glow plugs warming · starter follows."
			elif engine_state in ["stopped", "off", ""]:
				_engine.text = "ENGINE OFF  ·  I TO START"
			else:
				_engine.text = "ENGINE " + engine_state.to_upper()
	_ignition_message.text = _snapshot_text(snapshot, "ignition_message", default_ignition_message)
	_ignition_progress.visible = starting
	_ignition_progress.value = clampf(float(snapshot.get("ignition_progress", snapshot.get("glow", 0.0))), 0.0, 1.0)
	_start_stop.text = "I  Stop" if engine_state == "running" else "I  Cancel" if starting else "I  Start"
	_start_stop.disabled = not stopped or engine_state == "seized"
	_start_stop.tooltip_text = "Stop the jeep before using ignition." if not stopped else "Recover and repair the seized engine first." if engine_state == "seized" else "Start / stop diesel"
	var rpm := maxi(0, roundi(float(snapshot.get("rpm", 0.0))))
	_rpm.text = _thousands(rpm) + " rpm"
	_revs.value = rpm
	_fuel.text = "%d%% fuel" % roundi(clampf(float(snapshot.get("fuel", 1.0)), 0.0, 1.0) * 100.0)
	_fuel.modulate = GOLD if float(snapshot.get("fuel", 1.0)) < 0.2 else MUTED
	_brake.text = "PARKING BRAKE" if bool(snapshot.get("parking", false)) else "SPACE  Parking brake"
	_brake.modulate = GOLD if bool(snapshot.get("parking", false)) else MUTED
	_menu_open = bool(snapshot.get("menu_open", false))
	var was_menu_visible := _pause.visible
	_pause.visible = _menu_open
	_map_overlay.visible = _map_open and not _menu_open
	_service_subtitle.text = "NEARBY / " + mode.to_upper() + "  ·  " + _location.text
	var actions: Array = snapshot.get("nearby_actions", []) if snapshot.get("nearby_actions", []) is Array else []
	# Proximity distances vary with suspension idle. Keep an existing button
	# alive through pointer down/up unless its displayed meaning has changed.
	var display_actions: Array = []
	for action in actions:
		display_actions.append([action.get("id", ""), action.get("label", ""), action.get("enabled", true), action.get("reason", "")])
	var action_hash := hash(display_actions)
	if _menu_open and action_hash != _last_action_hash:
		_rebuild_actions(actions)
		_last_action_hash = action_hash
	if _menu_open and not was_menu_visible:
		_resume.grab_focus()
	var player: Vector3 = snapshot.get("player_position", Vector3.ZERO) if snapshot.get("player_position", Vector3.ZERO) is Vector3 else Vector3.ZERO
	var jeep: Vector3 = snapshot.get("jeep_position", Vector3.ZERO) if snapshot.get("jeep_position", Vector3.ZERO) is Vector3 else Vector3.ZERO
	var goal: Variant = snapshot.get("waypoint", null)
	_mini_routes.update_markers(player, jeep, goal, float(snapshot.get("map_yaw", 0.0)), snapshot.get("water_wheel"))
	_map_routes.update_markers(player, jeep, goal, float(snapshot.get("map_yaw", 0.0)), snapshot.get("water_wheel"))


func toggle_map() -> void:
	if not _built:
		setup()
	_map_open = not _map_open
	_map_overlay.visible = _map_open and not _menu_open
	map_visibility_changed.emit(_map_open)


func is_map_open() -> bool:
	return _map_open


func close_map() -> void:
	var was_open := _map_open
	_map_open = false
	if _built:
		_map_overlay.visible = false
	if was_open:
		map_visibility_changed.emit(false)


func _build_heading() -> void:
	_title = VBoxContainer.new()
	_title.name = "JourneyTitle"
	_title.add_theme_constant_override("separation", 0)
	_title.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_screen.add_child(_title)
	var eyebrow := _label("Adventurous Keralam - Godot", 13, GOLD)
	_title.add_child(eyebrow)
	var title := _label("The road home", 34, CREAM, true)
	_title.add_child(title)
	_place = VBoxContainer.new()
	_place.name = "JourneyPlace"
	_place.add_theme_constant_override("separation", 5)
	_place.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_screen.add_child(_place)
	_location = _label("", 18)
	_location.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_place.add_child(_location)
	_weather = _label("", 11, MUTED)
	_weather.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_place.add_child(_weather)
	_connection = _label("INPUT DISCONNECTED  ·  Waiting to reconnect", 14, GOLD)
	_connection.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_connection.visible = false
	_screen.add_child(_connection)
	_notice = _label("", 16, CREAM)
	_notice.name = "JourneyNotice"
	_notice.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_notice.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_notice.max_lines_visible = 2
	_notice.visible = false
	_screen.add_child(_notice)


func _build_objective() -> void:
	_objective_card = PanelContainer.new()
	_objective_card.name = "JourneyObjective"
	_objective_card.add_theme_stylebox_override("panel", _panel(Color(0.035, 0.075, 0.065, 0.58), 0, 18))
	_objective_card.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_screen.add_child(_objective_card)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	_objective_card.add_child(row)
	var accent := ColorRect.new()
	accent.color = GOLD
	accent.custom_minimum_size.x = 2
	accent.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(accent)
	var stack := VBoxContainer.new()
	stack.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	stack.add_theme_constant_override("separation", 5)
	row.add_child(stack)
	stack.add_child(_label("THE WAY HOME", 10, GOLD))
	_objective = _label("", 19, CREAM, true)
	_objective.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	stack.add_child(_objective)
	_distance = _label("", 10, MUTED)
	_distance.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	stack.add_child(_distance)


func _build_prompt() -> void:
	_prompt_card = PanelContainer.new()
	_prompt_card.name = "ContextPrompt"
	_prompt_card.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_prompt_card.add_theme_stylebox_override("panel", _panel(Color(0.03, 0.065, 0.055, 0.76), 6, 15))
	_screen.add_child(_prompt_card)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	_prompt_card.add_child(row)
	var key := PanelContainer.new()
	key.add_theme_stylebox_override("panel", _panel(Color(0.9, 0.9, 0.8, 0.08), 4, 3, Color(0.9, 0.9, 0.8, 0.32)))
	key.custom_minimum_size = Vector2(38, 38)
	key.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(key)
	_keycap = _label("E", 23)
	_keycap.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	key.add_child(_keycap)
	var stack := VBoxContainer.new()
	stack.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	stack.add_theme_constant_override("separation", 3)
	row.add_child(stack)
	_prompt = _label("", 20, CREAM, true)
	_prompt.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	stack.add_child(_prompt)
	_prompt_hint = _label("", 11, MUTED)
	_prompt_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	stack.add_child(_prompt_hint)
	_mode = _label("ON FOOT", 11, MUTED)
	_mode.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_screen.add_child(_mode)
	var help := _label("TAB  Service    /    ESC  Pause", 11, MUTED)
	help.name = "HelpHint"
	help.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_screen.add_child(help)


func _build_instruments() -> void:
	_instruments = PanelContainer.new()
	_instruments.name = "DrivingInstruments"
	_instruments.add_theme_stylebox_override("panel", _panel(Color(0.035, 0.07, 0.06, 0.86), 6, 12, Color(0.7, 0.75, 0.6, 0.14)))
	_instruments.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_screen.add_child(_instruments)
	var stack := VBoxContainer.new()
	stack.add_theme_constant_override("separation", 4)
	_instruments.add_child(stack)
	_drive_mode = _label("", 10, MUTED)
	_drive_mode.name = "DriveRangeStatus"
	stack.add_child(_drive_mode)
	var digits := HBoxContainer.new()
	digits.add_theme_constant_override("separation", 8)
	stack.add_child(digits)
	_speed = _label("0", 44)
	_speed.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	digits.add_child(_speed)
	var unit := _label("km/h", 12, MUTED)
	unit.size_flags_vertical = Control.SIZE_SHRINK_END
	digits.add_child(unit)
	var gear_stack := VBoxContainer.new()
	gear_stack.add_theme_constant_override("separation", 0)
	gear_stack.custom_minimum_size.x = 38
	digits.add_child(gear_stack)
	gear_stack.add_child(_label("GEAR", 9, GOLD))
	_gear = _label("N", 28, CREAM, true)
	_gear.name = "ActualGear"
	_gear.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	gear_stack.add_child(_gear)
	_revs = ProgressBar.new()
	_revs.min_value = 0
	_revs.max_value = 4000
	_revs.show_percentage = false
	_revs.custom_minimum_size.y = 3
	_revs.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_revs.add_theme_stylebox_override("background", _panel(Color(0.8, 0.85, 0.75, 0.12), 0, 0))
	_revs.add_theme_stylebox_override("fill", _panel(GREEN, 0, 0))
	stack.add_child(_revs)
	var values := HBoxContainer.new()
	_rpm = _label("", 11, MUTED)
	_rpm.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	values.add_child(_rpm)
	_fuel = _label("", 11, MUTED)
	values.add_child(_fuel)
	stack.add_child(values)
	var engine_row := HBoxContainer.new()
	engine_row.add_theme_constant_override("separation", 6)
	stack.add_child(engine_row)
	_engine = _label("", 11, GREEN)
	_engine.name = "EngineStage"
	_engine.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_engine.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	engine_row.add_child(_engine)
	_start_stop = _dashboard_button("I  Start", "start-stop")
	_start_stop.toggle_mode = false
	_start_stop.size_flags_horizontal = Control.SIZE_SHRINK_END
	_start_stop.custom_minimum_size = Vector2(72, 25)
	engine_row.add_child(_start_stop)
	_ignition_message = _label("", 11, MUTED)
	_ignition_message.name = "IgnitionMessage"
	_ignition_message.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	stack.add_child(_ignition_message)
	_ignition_progress = ProgressBar.new()
	_ignition_progress.name = "IgnitionProgress"
	_ignition_progress.max_value = 1.0
	_ignition_progress.step = 0.001
	_ignition_progress.show_percentage = false
	_ignition_progress.custom_minimum_size.y = 3
	_ignition_progress.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ignition_progress.add_theme_stylebox_override("background", _panel(Color(0.8, 0.85, 0.75, 0.12), 0, 0))
	_ignition_progress.add_theme_stylebox_override("fill", _panel(GOLD, 0, 0))
	stack.add_child(_ignition_progress)
	var ranges := HBoxContainer.new()
	ranges.name = "DriveRangeButtons"
	ranges.add_theme_constant_override("separation", 6)
	stack.add_child(ranges)
	var range_group := ButtonGroup.new()
	for choice: Array in [["D", "range-drive"], ["N", "range-neutral"], ["R", "range-reverse"]]:
		var button := _dashboard_button(choice[0], choice[1])
		button.name = "DriveRange" + str(choice[0])
		button.button_group = range_group
		_range_buttons[choice[0]] = button
		ranges.add_child(button)
	_drive_hint = _label("", 11, CREAM)
	_drive_hint.name = "DriveHint"
	_drive_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	stack.add_child(_drive_hint)
	_transfer_status = _label("", 10, MUTED)
	_transfer_status.name = "TransferStatus"
	stack.add_child(_transfer_status)
	var transfers := HBoxContainer.new()
	transfers.name = "TransferButtons"
	transfers.add_theme_constant_override("separation", 6)
	stack.add_child(transfers)
	var transfer_group := ButtonGroup.new()
	for range_name: String in ["2H", "4H", "4L"]:
		var button := _dashboard_button(range_name, "transfer-" + range_name)
		button.name = "Transfer" + range_name
		button.button_group = transfer_group
		_transfer_buttons[range_name] = button
		transfers.add_child(button)
	_transfer_hint = _label("", 10, MUTED)
	_transfer_hint.name = "TransferHint"
	_transfer_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	stack.add_child(_transfer_hint)
	_brake = _label("", 10, MUTED)
	stack.add_child(_brake)
	_pointer_hint = _label("", 10, GOLD)
	_pointer_hint.name = "PointerHint"
	_pointer_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	stack.add_child(_pointer_hint)
	_instruments.visible = false


func _build_maps() -> void:
	var data := _routes()
	_mini = VBoxContainer.new()
	_mini.name = "MiniMap"
	_mini.add_theme_constant_override("separation", 7)
	_mini.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_screen.add_child(_mini)
	_mini.add_child(_label("N  /  ESTATE ROUTES", 10, MUTED))
	_mini_routes = RouteMap.new()
	_mini_routes.name = "MiniRoutes"
	_mini_routes.custom_minimum_size = Vector2(180, 156)
	_mini_routes.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_mini_routes.configure(data, false)
	_mini_routes.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	_mini_routes.gui_input.connect(_on_mini_input)
	_mini.add_child(_mini_routes)
	_mini.add_child(_label("M  Open route map", 11, MUTED))
	_map_overlay = _overlay("ExpandedMap", Color(0.01, 0.035, 0.025, 0.66))
	_map_panel = Panel.new()
	_map_panel.name = "RoutePanel"
	_map_panel.add_theme_stylebox_override("panel", _panel(Color(0.035, 0.075, 0.065, 0.98), 8, 0, Color(0.7, 0.75, 0.6, 0.2)))
	_map_overlay.add_child(_map_panel)
	_map_header = _label("The estate roads", 32, CREAM, true)
	_map_panel.add_child(_map_header)
	_map_close = _button("Close  /  M")
	_map_close.pressed.connect(toggle_map)
	_map_panel.add_child(_map_close)
	_map_routes = RouteMap.new()
	_map_routes.name = "ExpandedRoutes"
	_map_routes.configure(data, true)
	_map_routes.mouse_default_cursor_shape = Control.CURSOR_CROSS
	_map_routes.gui_input.connect(_on_map_input)
	_map_panel.add_child(_map_routes)
	_map_legend = _label("YOU  ▲      JEEP  ▰      WAYPOINT  ◇    /    Click a road to set your destination", 12, MUTED)
	_map_legend.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_map_panel.add_child(_map_legend)
	_map_overlay.visible = false


func _build_service_menu() -> void:
	_pause = _overlay("PauseMenu", Color(0.01, 0.025, 0.02, 0.67))
	_service_panel = PanelContainer.new()
	_service_panel.name = "ServicePanel"
	_service_panel.add_theme_stylebox_override("panel", _panel(Color(0.035, 0.075, 0.065, 0.98), 8, 25, Color(0.7, 0.75, 0.6, 0.2)))
	_pause.add_child(_service_panel)
	var stack := VBoxContainer.new()
	stack.add_theme_constant_override("separation", 14)
	_service_panel.add_child(stack)
	stack.add_child(_label("Adventurous Keralam - Godot  /  Paused", 11, GOLD))
	stack.add_child(_label("The road can wait.", 34, CREAM, true))
	_service_subtitle = _label("", 11, MUTED)
	_service_subtitle.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	stack.add_child(_service_subtitle)
	var scroll := ScrollContainer.new()
	scroll.name = "NearbyActions"
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.custom_minimum_size.y = 80
	stack.add_child(scroll)
	_action_list = VBoxContainer.new()
	_action_list.add_theme_constant_override("separation", 7)
	_action_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(_action_list)
	_controls = _label("WASD  Walk / drive     SHIFT  Jog     E  Interact / enter / exit\nQ  Nearby action     I  Engine (seated)     SPACE  Parking brake\nV  Camera     TAB  Service     M  Map     T  Rain     ESC  Pause", 12, MUTED)
	_controls.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	stack.add_child(_controls)
	var buttons := HBoxContainer.new()
	buttons.add_theme_constant_override("separation", 10)
	stack.add_child(buttons)
	_resume = _button("Resume journey", true)
	_resume.name = "ResumeButton"
	_resume.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_resume.pressed.connect(func(): resume_requested.emit())
	buttons.add_child(_resume)
	var quit_button := _button("Quit")
	quit_button.name = "QuitButton"
	quit_button.custom_minimum_size.x = 105
	quit_button.pressed.connect(func(): quit_requested.emit())
	buttons.add_child(quit_button)
	_pause.visible = false


func _rebuild_actions(actions: Array) -> void:
	var focused_id := ""
	var focused := _screen.get_viewport().gui_get_focus_owner()
	if is_instance_valid(focused):
		focused_id = str(focused.get_meta("action_id", ""))
	for child in _action_list.get_children():
		_action_list.remove_child(child)
		child.queue_free()
	if actions.is_empty():
		var empty := _label("No service actions within reach.\nMove closer to the jeep to inspect or use it.", 16, MUTED)
		empty.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_action_list.add_child(empty)
	for item: Variant in actions:
		if not item is Dictionary:
			continue
		var action_id := str(item.get("id", ""))
		var button := _button(str(item.get("label", action_id)))
		button.alignment = HORIZONTAL_ALIGNMENT_LEFT
		button.disabled = not bool(item.get("enabled", true))
		button.set_meta("action_id", action_id)
		button.pressed.connect(_emit_action.bind(action_id))
		_action_list.add_child(button)
		var reason := str(item.get("reason", ""))
		if button.disabled and not reason.is_empty():
			var explanation := _label("   " + reason, 12, GOLD)
			explanation.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_action_list.add_child(explanation)
		if action_id == focused_id and not button.disabled:
			button.grab_focus()


func _emit_action(action: String) -> void:
	action_requested.emit(action)


func _layout() -> void:
	if not _built or _pause == null:
		return
	var viewport := _screen.size
	var compact := viewport.x < 1100.0 or viewport.y < 720.0
	var margin := 20.0 if compact else 32.0
	var map_size := 140.0 if compact else 180.0
	_title.position = Vector2(margin, margin - 3)
	_title.size = Vector2(320, 70)
	_place.position = Vector2(viewport.x - margin - 350, margin)
	_place.size = Vector2(350, 60)
	_objective_card.position = Vector2(margin, 105 if compact else 121)
	_objective_card.size = Vector2(300 if compact else 355, 0)
	_mini_routes.custom_minimum_size = Vector2(map_size, map_size)
	_mini.position = Vector2(margin, viewport.y - margin - map_size - 45)
	_mini.size = Vector2(map_size, map_size + 45)
	var prompt_width := 340.0 if compact else 460.0
	_prompt_card.position = Vector2((viewport.x - prompt_width) * 0.5, viewport.y - margin - 100)
	_prompt_card.size = Vector2(prompt_width, 80)
	_mode.position = Vector2(viewport.x * 0.5 - 150, viewport.y - margin - 125)
	_mode.size = Vector2(300, 20)
	var help: Control = _screen.get_node("HelpHint")
	help.position = Vector2(viewport.x * 0.5 - 180, viewport.y - margin - 15)
	help.size = Vector2(360, 20)
	var instrument_width := 280.0 if compact else 306.0
	_instruments.size = Vector2(instrument_width, 0)
	_instruments.position = Vector2(viewport.x - margin - _instruments.size.x, viewport.y - margin - _instruments.size.y)
	var notice_left := maxf(margin + map_size + 16.0, viewport.x * 0.5 - 300.0)
	var notice_right := minf(_instruments.position.x - 16.0, viewport.x * 0.5 + 300.0)
	_notice.position = Vector2(notice_left, viewport.y - margin - 178)
	_notice.size = Vector2(maxf(160.0, notice_right - notice_left), 45)
	_connection.position = Vector2(viewport.x * 0.5 - 250, 15)
	_connection.size = Vector2(500, 30)
	var panel_size := Vector2(minf(700, viewport.x - 48), minf(735, viewport.y - 64))
	villager_editor.size = Vector2(minf(460,viewport.x-32),villager_editor.get_combined_minimum_size().y)
	villager_editor.position=(viewport-villager_editor.size)*.5
	_service_panel.position = (viewport - panel_size) * 0.5
	_service_panel.size = panel_size
	var route_size := Vector2(minf(1060, viewport.x - 64), minf(750, viewport.y - 64))
	_map_panel.position = (viewport - route_size) * 0.5
	_map_panel.size = route_size
	_map_header.position = Vector2(26, 19)
	_map_header.size = Vector2(route_size.x - 210, 48)
	_map_close.position = Vector2(route_size.x - 146, 25)
	_map_close.size = Vector2(120, 38)
	_map_routes.position = Vector2(26, 82)
	_map_routes.size = Vector2(route_size.x - 52, route_size.y - 148)
	_map_legend.position = Vector2(26, route_size.y - 49)
	_map_legend.size = Vector2(route_size.x - 52, 40)


func _on_mini_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
		toggle_map()
		_mini_routes.accept_event()


func _on_map_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
		if _map_routes.map_rect.has_point(event.position):
			waypoint_requested.emit(_map_routes.world_from_point(event.position))
		_map_routes.accept_event()


func _label(text: String, font_size: int, color: Color = CREAM, serif := false) -> Label:
	var label := Label.new()
	label.text = text
	label.add_theme_font_override("font", _serif if serif else _sans)
	label.add_theme_font_size_override("font_size", font_size)
	label.add_theme_color_override("font_color", color)
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return label


func _button(text: String, primary := false) -> Button:
	var button := Button.new()
	button.text = text
	button.custom_minimum_size.y = 42
	button.add_theme_font_size_override("font_size", 15)
	button.add_theme_color_override("font_color", INK if primary else CREAM)
	button.add_theme_color_override("font_focus_color", INK if primary else CREAM)
	button.add_theme_color_override("font_hover_color", CREAM)
	button.add_theme_color_override("font_pressed_color", INK)
	button.add_theme_color_override("font_disabled_color", Color(0.75, 0.78, 0.69, 0.48))
	button.add_theme_stylebox_override("normal", _panel(GOLD if primary else Color(0.6, 0.7, 0.6, 0.06), 4, 12, Color(0.7, 0.75, 0.6, 0.2)))
	button.add_theme_stylebox_override("hover", _panel(Color(0.2, 0.3, 0.22, 1.0), 4, 12, GOLD))
	button.add_theme_stylebox_override("pressed", _panel(GOLD, 4, 12))
	button.add_theme_stylebox_override("disabled", _panel(Color(0.6, 0.7, 0.6, 0.025), 4, 12, Color(0.7, 0.75, 0.6, 0.08)))
	button.add_theme_stylebox_override("focus", _panel(Color.TRANSPARENT, 4, 0, GOLD))
	return button


func _dashboard_button(text: String, action: String) -> Button:
	var button := _button(text)
	button.custom_minimum_size.y = 28
	button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	button.add_theme_font_size_override("font_size", 12)
	button.add_theme_stylebox_override("normal", _panel(Color(0.6, 0.7, 0.6, 0.06), 4, 5, Color(0.7, 0.75, 0.6, 0.25)))
	button.add_theme_stylebox_override("hover", _panel(Color(0.2, 0.3, 0.22), 4, 5, GOLD))
	button.add_theme_stylebox_override("pressed", _panel(GOLD, 4, 5))
	button.add_theme_stylebox_override("disabled", _panel(Color(0.6, 0.7, 0.6, 0.025), 4, 5, Color(0.7, 0.75, 0.6, 0.08)))
	button.toggle_mode = true
	button.set_meta("action_id", action)
	button.pressed.connect(_emit_action.bind(action))
	return button


func _snapshot_text(snapshot: Dictionary, key: String, fallback: String) -> String:
	var value: Variant = snapshot.get(key, fallback)
	if value is String or value is StringName:
		var supplied := str(value).strip_edges()
		if not supplied.is_empty():
			return supplied
	return fallback


func _panel(color: Color, radius: int, padding: int, border := Color.TRANSPARENT) -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = color
	style.set_corner_radius_all(radius)
	style.content_margin_left = padding
	style.content_margin_right = padding
	style.content_margin_top = padding
	style.content_margin_bottom = padding
	style.border_color = border
	if border.a > 0.0:
		style.set_border_width_all(1)
	return style


func _overlay(node_name: String, shade: Color) -> Control:
	var overlay := Control.new()
	overlay.name = node_name
	overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	overlay.mouse_filter = Control.MOUSE_FILTER_STOP
	_screen.add_child(overlay)
	var scrim := ColorRect.new()
	scrim.color = shade
	scrim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	scrim.mouse_filter = Control.MOUSE_FILTER_IGNORE
	overlay.add_child(scrim)
	return overlay


func _format_distance(distance: float) -> String:
	return "%.1f km" % (distance / 1000.0) if distance >= 1000.0 else "%d m" % roundi(distance)


func _thousands(value: int) -> String:
	return str(value / 1000) + ",%03d" % (value % 1000) if value >= 1000 else str(value)


static func _routes() -> Dictionary:
	if not _route_cache.is_empty():
		return _route_cache
	_route_cache = {"bounds": Rect2(-75, -70, 310, 205), "roads": []}
	if not FileAccess.file_exists("res://assets/test-world.json"):
		return _route_cache
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://assets/test-world.json"))
	if not parsed is Dictionary:
		return _route_cache
	var bounds: Array = preload("res://scripts/test_world.gd").travel_bounds()
	if bounds.size() == 4:
		_route_cache["bounds"] = Rect2(float(bounds[0]), float(bounds[2]), maxf(1, float(bounds[1]) - float(bounds[0])), maxf(1, float(bounds[3]) - float(bounds[2])))
	var routes:Array=preload("res://scripts/test_world.gd").config().roads.duplicate()
	if preload("res://scripts/terrain_chunks.gd").enabled:
		routes.append({"points":preload("res://scripts/terrain_chunks.gd").all()[0].road.slice(1),"surface":"laterite"})
	for road: Dictionary in routes:
		var points := PackedVector2Array()
		for point: Array in road.get("points", []):
			if point.size() >= 2:
				points.append(Vector2(float(point[0]), float(point[1])))
		if points.size() > 1:
			_route_cache["roads"].append({"points": points, "surface": road.get("surface", "tar")})
	return _route_cache


class RouteMap:
	extends Control
	var bounds := Rect2(-75, -70, 310, 205)
	var map_rect := Rect2()
	var _roads: Array = []
	var _scaled_roads: Array[PackedVector2Array] = []
	var _road_colors: Array[Color] = []
	var _player := Vector3.ZERO
	var _jeep := Vector3.ZERO
	var _goal: Variant = null
	var _water_wheel: Variant = null
	var _yaw := 0.0
	var _expanded := false
	var _marker_triangle := PackedVector2Array([Vector2(0, -7), Vector2(-4.5, 5), Vector2(0, 3), Vector2(4.5, 5)])
	var _triangle := PackedVector2Array()
	var _diamond := PackedVector2Array([Vector2(0, -6), Vector2(6, 0), Vector2(0, 6), Vector2(-6, 0), Vector2(0, -6)])
	var _goal_diamond := PackedVector2Array()

	func configure(data: Dictionary, expanded: bool) -> void:
		bounds = data.get("bounds", bounds)
		_roads = data.get("roads", [])
		_expanded = expanded
		mouse_filter = Control.MOUSE_FILTER_STOP
		resized.connect(_cache_geometry)
		_triangle.resize(4)
		_goal_diamond.resize(5)
		_cache_geometry()


	func _cache_geometry() -> void:
		var inset := 24.0 if _expanded else 12.0
		var available := (size - Vector2.ONE * inset * 2.0).max(Vector2.ONE)
		var scale_factor := minf(available.x / bounds.size.x, available.y / bounds.size.y)
		map_rect = Rect2((size - bounds.size * scale_factor) * 0.5, bounds.size * scale_factor)
		_scaled_roads.clear()
		_road_colors.clear()
		for road: Dictionary in _roads:
			var points := PackedVector2Array()
			for point: Vector2 in road["points"]:
				points.append(map_point(point))
			_scaled_roads.append(points)
			if _expanded:
				_road_colors.append(Color("474b43") if road["surface"]=="tar" else Color("945b39") if road["surface"]=="laterite" else Color("687349"))
				continue
			_road_colors.append(Color("a8bba1") if road["surface"] == "tar" else Color("a69270") if road["surface"] == "laterite" else Color("617e6b"))
		queue_redraw()


	func update_markers(player: Vector3, jeep: Vector3, goal: Variant, yaw: float, water_wheel: Variant = null) -> void:
		if _player == player and _jeep == jeep and _goal == goal and is_equal_approx(_yaw, yaw) and _water_wheel == water_wheel:
			return
		_player = player
		_jeep = jeep
		_goal = goal
		_water_wheel = water_wheel
		_yaw = yaw
		queue_redraw()


	func map_point(world: Vector2) -> Vector2:
		return map_rect.position + ((world - bounds.position) / bounds.size) * map_rect.size


	func world_from_point(point: Vector2) -> Vector3:
		var world := bounds.position + (point - map_rect.position) / map_rect.size * bounds.size
		return Vector3(world.x, 0, world.y)


	func _draw() -> void:
		draw_rect(Rect2(Vector2.ZERO, size), Color("d7c9a5") if _expanded else Color(0.025, 0.065, 0.05, 0.9))
		draw_rect(Rect2(Vector2.ONE, size - Vector2.ONE * 2), Color(0.6, 0.7, 0.6, 0.25), false, 1.0)
		for index in range(1, 5):
			var x := size.x * index / 5.0
			var y := size.y * index / 5.0
			draw_line(Vector2(x, 0), Vector2(x, size.y), Color(.32,.24,.14,.18) if _expanded else Color(0.5, 0.7, 0.5, 0.055), 1)
			draw_line(Vector2(0, y), Vector2(size.x, y), Color(.32,.24,.14,.18) if _expanded else Color(0.5, 0.7, 0.5, 0.055), 1)
		for index in _scaled_roads.size():
			draw_polyline(_scaled_roads[index], Color("eee5ca") if _expanded else Color(0.01, 0.03, 0.02, 0.6), 7.0 if _expanded else 4.0, true)
			draw_polyline(_scaled_roads[index], _road_colors[index], 2.8 if _expanded else 1.5, true)
		if _expanded:
			var sites := [[Vector3(-4,0,148),"Irrigation office",Vector2(7,3)], [Vector3(-22,0,211),"Powerhouse",Vector2(-76,14)], [Vector3(13,0,203),"Substation",Vector2(7,5)], [Vector3(-28,0,230),"Dam",Vector2(-34,-4)], [Vector3(-34,0,275),"Reservoir",Vector2(7,3)]]
			for site in sites:
				var marker := _clamped_point(site[0])
				var ink := Color("345746")
				draw_circle(marker,2.5,ink)
				draw_string(ThemeDB.fallback_font,marker+Vector2(site[2]),site[1],HORIZONTAL_ALIGNMENT_LEFT,-1,12,ink)
		var player := _clamped_point(_player)
		var jeep := _clamped_point(_jeep)
		if _water_wheel is Vector3:
			var lift := _clamped_point(_water_wheel)
			var ink := Color("286666") if _expanded else Color("78c4bd")
			draw_arc(lift, 5., 0., TAU, 16, ink, 2., true)
			if _expanded:
				draw_string(ThemeDB.fallback_font, lift+Vector2(9,4), "Paddy water wheel", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, ink)
		if _goal is Vector3:
			var target := _clamped_point(_goal)
			draw_dashed_line(player, target, Color(.5,.23,.12,.72) if _expanded else Color(0.82, 0.67, 0.43, 0.42), 1.2, 5.0)
			for index in _diamond.size():
				_goal_diamond[index] = target + _diamond[index]
			draw_polyline(_goal_diamond, Color("803a24") if _expanded else Color("d2ad71"), 1.6, true)
		draw_rect(Rect2(jeep - Vector2(5, 3), Vector2(10, 6)), Color("803a24") if _expanded else Color("d2ad71"))
		draw_circle(player, 10.0, Color(0.8, 0.9, 0.8, 0.11))
		for index in _marker_triangle.size():
			_triangle[index] = player + _marker_triangle[index].rotated(_yaw)
		draw_colored_polygon(_triangle, Color("174c47") if _expanded else Color("f3edda"))
		var font := ThemeDB.fallback_font
		draw_string(font, Vector2(size.x - 18, 18), "N", HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color("4f5942") if _expanded else Color("b5bdb0"))
		if _expanded:
			draw_string(font, Vector2(18, size.y - 16), "KURINJI  /  KERALA", HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color("4f5942"))


	func _clamped_point(world: Vector3) -> Vector2:
		return map_point(Vector2(world.x, world.z)).clamp(map_rect.position, map_rect.end)

func edit_villagers(book) -> void:
	_service_panel.hide()
	villager_editor.edit(book)
	_layout()

func close_villagers() -> void:
	villager_editor.hide()
	_service_panel.show()
