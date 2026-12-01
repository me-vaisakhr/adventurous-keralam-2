extends SceneTree

var failures: Array[String] = []
var chosen_actions: Array[String] = []

class SnapshotGame:
	extends Node
	var snapshot: Dictionary = {}
	func ui_snapshot() -> Dictionary:
		return snapshot

func _initialize() -> void:
	call_deferred("run")

func check(value: bool, label: String) -> void:
	print(("PASS " if value else "FAIL ") + label)
	if not value:
		failures.append(label)

func run() -> void:
	root.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED
	root.content_scale_size = Vector2i.ZERO
	root.size = Vector2i(1440, 900)
	var game := SnapshotGame.new()
	root.add_child(game)
	var hud: CanvasLayer = load("res://adventure/hud.gd").new()
	root.add_child(hud)
	hud.action_requested.connect(func(action: String): chosen_actions.append(action))
	game.snapshot = {"mode": "Driving", "engine": false, "drive_mode": "automatic", "drive_range": "D",
		"speed_kmh": 0.0, "gear": "N", "transfer": "2H", "hubs": "free", "parking": true}
	hud.setup(game)
	await process_frame
	var instruments: Control = hud.find_child("DrivingInstruments", true, false)
	var drive := action_button(hud, "range-drive")
	var neutral := action_button(hud, "range-neutral")
	var reverse := action_button(hud, "range-reverse")
	check(drive != null and neutral != null and reverse != null, "seated driver always sees native D / N / R range buttons")
	if drive == null or neutral == null or reverse == null:
		finish(hud, game)
		return
	check(drive.text == "D" and neutral.text == "N" and reverse.text == "R", "range controls have concise familiar labels")
	check(drive.button_pressed and not neutral.button_pressed and not reverse.button_pressed,
		"selected drive range remains highlighted when actual gearbox telemetry is neutral")
	check("AUTOMATIC" in visible_text(instruments) and "N" in visible_text(instruments),
		"automatic mode and actual gear are both visible")
	check("W accelerates" in visible_text(instruments) and "S brakes" in visible_text(instruments) and "R" in visible_text(instruments),
		"automatic driving instructions explain accelerator, brake and deliberate reverse selection")
	await click(drive)
	await click(neutral)
	await click(reverse)
	check(chosen_actions == ["range-drive", "range-neutral", "range-reverse"],
		"native range button signals send the existing stable game action ids")
	check(drive.mouse_filter == Control.MOUSE_FILTER_STOP and drive.focus_mode == Control.FOCUS_ALL,
		"range buttons accept pointer and keyboard focus when the game releases its cursor")
	game.snapshot.merge({"drive_range": "R", "gear": "R", "speed_kmh": 0.0}, true)
	hud.refresh(game, 0.016)
	check(reverse.button_pressed and not drive.button_pressed, "reverse highlight follows the authoritative snapshot")
	check("W backs up" in visible_text(instruments) and "choose D" in visible_text(instruments), "reverse instructions explain backing up and choosing forward again")
	game.snapshot["speed_kmh"] = 9.0
	hud.refresh(game, 0.016)
	check(drive.disabled and not reverse.disabled and not neutral.disabled, "moving reverse keeps R active and allows neutral while blocking a forward direction change")
	game.snapshot.merge({"drive_range": "N", "gear": "N", "signed_speed_kmh": -9.0}, true)
	hud.refresh(game, 0.016)
	check(drive.disabled and not neutral.disabled, "neutral cannot bypass the forward guard while signed speed is still backward")
	var reverse_neutral_action_count := chosen_actions.size()
	await click(drive)
	check(chosen_actions.size() == reverse_neutral_action_count, "native D click through neutral cannot request forward while the jeep is still backing up")
	game.snapshot["signed_speed_kmh"] = 9.0
	hud.refresh(game, 0.016)
	check(reverse.disabled and not neutral.disabled, "neutral preserves the reverse guard while signed speed is still forward")
	game.snapshot.erase("signed_speed_kmh")
	hud.refresh(game, 0.016)
	check(not drive.disabled and reverse.disabled and not neutral.disabled, "legacy unsigned snapshots retain the existing selector-based direction guard")
	game.snapshot.merge({"drive_range": "D", "gear": "2", "speed_kmh": 14.0}, true)
	hud.refresh(game, 0.016)
	check(reverse.disabled and "Stop" in reverse.tooltip_text, "moving driver cannot click reverse and sees its stop-first constraint")
	check("Stop" in visible_text(instruments), "stop-before-reverse instruction remains readable without hovering")
	var action_count := chosen_actions.size()
	await click(reverse)
	check(chosen_actions.size() == action_count, "native pointer click on disabled reverse cannot request a direction change")
	game.snapshot["speed_kmh"] = 0.0
	hud.refresh(game, 0.016)
	check(not reverse.disabled, "stopping restores deliberate reverse selection")
	var two_high := action_button(hud, "transfer-2H")
	var four_high := action_button(hud, "transfer-4H")
	var four_low := action_button(hud, "transfer-4L")
	check(two_high != null and four_high != null and four_low != null, "transfer has native 2H / 4H / 4L choices")
	if two_high == null or four_high == null or four_low == null:
		finish(hud, game)
		return
	check(two_high.button_pressed and "HUBS FREE" in visible_text(instruments), "current 2H and free front hubs are explicit")
	check(four_high.disabled and four_low.disabled and "lock both front hubs" in visible_text(instruments), "free front hubs visibly explain why 4H and 4L are unavailable")
	await click(four_high)
	await click(four_low)
	check(chosen_actions.size() == action_count, "native pointer clicks cannot engage 4H / 4L with free hubs")
	var transfer_hint: Label = hud.find_child("TransferHint", true, false)
	check(transfer_hint != null and "2H" in transfer_hint.text and "road" in transfer_hint.text
		and "4H" in transfer_hint.text and "gravel" in transfer_hint.text and "mud" in transfer_hint.text
		and "4L" in transfer_hint.text and "steep" in transfer_hint.text and "lock" in transfer_hint.text,
		"persistent transfer guidance explains terrain and stopped plus locked-hub preparation")
	game.snapshot["hubs"] = "locked"
	hud.refresh(game, 0.016)
	check(not four_high.disabled and not four_low.disabled, "stopped jeep with locked front hubs enables deliberate four-wheel drive selection")
	await click(two_high)
	await click(four_high)
	await click(four_low)
	check(chosen_actions.slice(3) == ["transfer-2H", "transfer-4H", "transfer-4L"],
		"explicit transfer buttons request their chosen range without automatic switching")
	game.snapshot.merge({"transfer": "4L", "hubs": "locked", "speed_kmh": 12.0}, true)
	hud.refresh(game, 0.016)
	check(four_low.button_pressed and "HUBS LOCKED" in visible_text(instruments), "selected low range and locked hubs stay visible")
	check(two_high.disabled and four_high.disabled and four_low.disabled, "transfer changes wait until the jeep is stopped")
	game.snapshot.merge({"transfer": "N", "hubs": "locked", "speed_kmh": 0.0}, true)
	hud.refresh(game, 0.016)
	var transfer_status: Label = hud.find_child("TransferStatus", true, false)
	check("TRANSFER N" in transfer_status.text and not two_high.button_pressed and not four_high.button_pressed and not four_low.button_pressed,
		"transfer neutral remains explicit with no false 2H / 4H / 4L selection")
	check(transfer_status.modulate == Color("d2ad71") and "neutral" in transfer_hint.text.to_lower()
		and "Stop" in transfer_hint.text and "select" in transfer_hint.text.to_lower(),
		"transfer neutral uses warning color and explains stopping before selecting a drive range")
	game.snapshot["speed_kmh"] = 0.0
	hud.refresh(game, 0.016)
	var start_stop := action_button(hud, "start-stop")
	check(start_stop != null, "engine card exposes the existing start / stop action")
	if start_stop != null:
		await click(start_stop)
		check(chosen_actions[-1] == "start-stop", "engine button sends the game-owned ignition action")
	await verify_ignition(hud, game, instruments)
	await verify_layout(hud, game)
	game.snapshot = {"mode": "Driving", "engine": true, "gear": "2", "ignition_stage": "unexpected-value",
		"drive_range": "unknown", "transfer": "unexpected-value", "hubs": "unexpected-value", "extra_future_field": {"ignored": true}}
	hud.refresh(game, 0.016)
	var text := visible_text(instruments)
	check("RUNNING" in text and "unexpected-value" not in text and "unknown" not in text,
		"optional unknown enum values keep a clean usable dashboard")
	game.snapshot = {"mode": "Driving", "engine": "stopped", "ignition": "heat", "glow": 0.43, "gear": "N"}
	hud.refresh(game, 0.016)
	check("PREHEATING 43%" in visible_text(instruments), "legacy ignition and glow fields still report preheat")
	game.snapshot = {}
	hud.refresh(game, 0.016)
	check(not instruments.visible, "leaving the driver seat hides the dashboard without stale states")
	finish(hud, game)

func verify_ignition(hud: CanvasLayer, game: SnapshotGame, instruments: Control) -> void:
	game.snapshot.merge({"speed_kmh": 0.0, "engine": "stopped", "ignition_stage": "glow", "glow": 0.57,
		"ignition_message": "Glow plugs warming · starter follows", "notice": "I · start diesel", "notification_tone": "progress"}, true)
	hud.refresh(game, 0.016)
	var progress: ProgressBar = hud.find_child("IgnitionProgress", true, false)
	check("PREHEATING 57%" in visible_text(instruments) and "Glow plugs warming" in visible_text(instruments),
		"preheat stage and its supplied message persist inside the engine card")
	check(progress != null and progress.visible and is_equal_approx(progress.value, 0.57), "preheat includes visible native progress")
	game.snapshot.merge({"ignition_stage": "cranking", "ignition_message": "Starter turning · wait for the diesel to catch",
		"ignition_progress": 0.35, "notice": "I · start diesel"}, true)
	hud.refresh(game, 0.016)
	check("CRANKING" in visible_text(instruments) and "Starter turning" in visible_text(instruments),
		"generic ignition notice cannot obscure the persistent cranking stage")
	check(progress != null and progress.visible and is_equal_approx(progress.value, 0.35), "cranking progress follows the game-owned assisted-start sequence")
	game.snapshot.merge({"engine": "running", "ignition_stage": "running", "ignition_message": "Diesel running · ready to drive"}, true)
	hud.refresh(game, 0.016)
	check("RUNNING" in visible_text(instruments) and "ready to drive" in visible_text(instruments), "successful start receives an unambiguous running state")
	check(progress != null and not progress.visible, "completed ignition removes its progress indicator")
	game.snapshot.merge({"engine": "stopped", "ignition_stage": "failed", "ignition_message": "Start failed · check fuel, then press I to retry",
		"notification_tone": "warning"}, true)
	hud.refresh(game, 0.016)
	check("START FAILED" in visible_text(instruments) and "press I to retry" in visible_text(instruments), "failed start explains a concrete recovery action")

func verify_layout(hud: CanvasLayer, game: SnapshotGame) -> void:
	game.snapshot.merge({"engine": "running", "ignition_stage": "running", "ignition_message": "Diesel running · ready to drive",
		"drive_hint": "Automatic: W accelerates / S brakes. Stop, then select R to reverse.",
		"transfer_hint": "2H road · 4H loose / wet gravel / mud\n4L slow steep / deep mud\n4H / 4L: stop + lock front hubs",
		"pointer_hint": "Hold Alt to use these controls · Tab opens full menu",
		"notice": "Choose 4H for wet gravel and mud; lock the front hubs first."}, true)
	for stretch: bool in [false, true]:
		root.content_scale_mode = Window.CONTENT_SCALE_MODE_CANVAS_ITEMS if stretch else Window.CONTENT_SCALE_MODE_DISABLED
		root.content_scale_size = Vector2i(1440, 900) if stretch else Vector2i.ZERO
		for resolution: Vector2i in [Vector2i(1440, 900), Vector2i(960, 600)]:
			root.size = resolution
			for frame in 6:
				hud.refresh(game, 0.016)
				await process_frame
			var transform := root.get_final_transform()
			var safe := Rect2(Vector2.ONE * 12.0, Vector2(resolution) - Vector2.ONE * 24.0)
			var dashboard: Control = hud.find_child("DrivingInstruments", true, false)
			var dashboard_rect: Rect2 = transform * dashboard.get_global_rect()
			check(safe.grow(0.1).encloses(dashboard_rect), "driver card fits %s with stretch %s" % [resolution, stretch])
			check("Hold Alt" in visible_text(dashboard), "driver sees the supplied pointer instruction at %s with stretch %s" % [resolution, stretch])
			for name: String in ["ContextPrompt", "MiniMap", "JourneyObjective", "JourneyPlace", "JourneyNotice"]:
				var control: Control = hud.find_child(name, true, false)
				if control != null and control.is_visible_in_tree():
					var rect: Rect2 = transform * control.get_global_rect()
					check(not dashboard_rect.intersects(rect), "driver card clears %s at %s with stretch %s" % [name, resolution, stretch])
			for id: String in ["range-drive", "range-neutral", "range-reverse", "transfer-2H", "transfer-4H", "transfer-4L"]:
				var button := action_button(hud, id)
				check(dashboard.get_global_rect().encloses(button.get_global_rect()), "%s remains inside driver card at %s with stretch %s" % [id, resolution, stretch])

func finish(hud: CanvasLayer, game: SnapshotGame) -> void:
	hud.queue_free()
	game.queue_free()
	print("DRIVE_FEEDBACK_FAILURES ", failures)
	quit(0 if failures.is_empty() else 1)

func click(button: Button) -> void:
	await process_frame
	for is_pressed: bool in [true, false]:
		var event := InputEventMouseButton.new()
		event.position = button.get_global_rect().get_center()
		event.global_position = event.position
		event.button_index = MOUSE_BUTTON_LEFT
		event.button_mask = MOUSE_BUTTON_MASK_LEFT if is_pressed else 0
		event.pressed = is_pressed
		root.push_input(event, true)
		await process_frame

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
	var text := ""
	if node is Label or node is Button:
		text += node.text + "\n"
	for child in node.get_children():
		text += visible_text(child)
	return text
