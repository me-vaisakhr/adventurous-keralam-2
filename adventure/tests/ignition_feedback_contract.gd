extends SceneTree

var failures: Array[String] = []
var presenter_script: Script

func _initialize() -> void:
	call_deferred("run")

func check(value: bool, label: String) -> void:
	print(("PASS " if value else "FAIL ") + label)
	if not value:
		failures.append(label)

func run() -> void:
	var path := "res://adventure/drive_feedback.gd"
	check(FileAccess.file_exists(path), "a pure presenter owns persistent ignition and driving feedback")
	if not failures.is_empty():
		finish()
		return
	presenter_script = load(path)
	check(presenter_script != null and presenter_script.can_instantiate(), "feedback presenter parses without a bridge or renderer")
	if not failures.is_empty():
		finish()
		return
	verify_live_start()
	verify_success()
	verify_failures()
	verify_cancellation()
	verify_driving_hints()
	verify_transfer_hints()
	verify_sparse_snapshots()
	finish()

func verify_live_start() -> void:
	var presenter = presenter_script.new()
	var state := snapshot()
	var context := controls()
	var result: Dictionary = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "off" and "I" in result.ignition_message and "start" in result.ignition_message,
		"a stopped diesel explains how I starts the engine")
	context.merge({"auto_start": true, "auto_start_phase": "heat", "auto_start_clock": 3.0}, true)
	state.jeep.glow = 0.43
	state.controls.key = "heat"
	state.notice = "I · start diesel"
	for frame in 7:
		result = presenter.update(state, context, 1.0)
	check(result.ignition_stage == "glow" and "43%" in result.ignition_message,
		"actual glow percentage persists throughout an assisted preheat")
	check(is_equal_approx(result.ignition_progress, 0.43) and result.notification_tone == "info",
		"preheat progress is actual measured glow rather than an expiring notice")
	check(result.notice == result.ignition_message and "I cancels" in result.drive_hint,
		"live preheat can replace a generic notice and makes cancellation clear")
	context.merge({"auto_start_phase": "crank", "auto_start_clock": 7.0}, true)
	state.controls.key = "start"
	state.jeep.engine = "cranking"
	for frame in 8:
		context.auto_start_clock = 7.0 + frame
		result = presenter.update(state, context, 1.0)
	check(result.ignition_stage == "cranking" and "Starter turning" in result.ignition_message,
		"cranking remains visible for the whole starter phase")
	check(result.ignition_progress >= 0.0 and result.ignition_progress <= 1.0 and "wait" in result.drive_hint,
		"starting guidance suspends accelerator instructions while its progress stays bounded")
	presenter.reset()
	state.jeep.glow = 1.4
	state.jeep.engine = "stopped"
	state.controls.key = "heat"
	context.auto_start_phase = "heat"
	context.auto_start_clock = 2.0
	result = presenter.update(state, context, 0.016)
	check(result.ignition_progress == 1.0 and "100%" in result.ignition_message, "glow presentation clamps malformed progress")
	presenter.reset()
	state.controls.key = "start"
	state.jeep.engine = "cranking"
	context.auto_start = false
	result = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "cranking", "manual starter telemetry receives the same persistent stage")
	presenter.reset()
	state = snapshot("stopped", "heat")
	presenter.update(state, context, 0.016)
	state.controls.key = "on"
	result = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "off" and result.notice.is_empty(), "releasing manual preheat before cranking is a normal part of starting")

func verify_success() -> void:
	var presenter = presenter_script.new()
	var state := snapshot("cranking", "start")
	var context := controls(true, "crank", 9.0)
	presenter.update(state, context, 0.016)
	state.jeep.engine = "running"
	state.controls.key = "on"
	context.auto_start = false
	var result: Dictionary = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "running" and result.notification_tone == "success" and "ready to drive" in result.notice,
		"a successful start receives an unambiguous running confirmation")
	result = presenter.update(state, context, 5.9)
	check(result.notification_tone == "success" and not result.notice.is_empty(), "running confirmation lasts six seconds")
	result = presenter.update(state, context, 0.2)
	check(result.ignition_stage == "running" and result.notification_tone == "info" and result.notice.is_empty(),
		"success expires without repeatedly announcing a stable running engine")
	state.jeep.engine = "stopped"
	state.controls.key = "off"
	result = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "off" and result.notice.is_empty(), "a normal engine stop never becomes a failed start")
	presenter.reset()
	state.jeep.engine = "running"
	state.controls.key = "on"
	result = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "running" and result.notice.is_empty(), "joining an already running jeep does not replay a start event")
	presenter.reset()
	state = snapshot("cranking", "start")
	context = controls(true, "crank", 9.0)
	presenter.update(state, context, 0.016)
	state = snapshot("running", "on")
	context.auto_start = false
	presenter.update(state, context, 0.016)
	state.jeep.engine = "stopped"
	result = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "off" and result.notice.is_empty(), "an early engine stop immediately clears the running confirmation")

func verify_failures() -> void:
	var cases := [
		{"label": "disconnected battery", "state": {"batteryConnected": false}, "jeep": {}, "word": "Reconnect"},
		{"label": "flat battery", "state": {}, "jeep": {"charge": 1.0}, "word": "battery"},
		{"label": "empty diesel tank", "state": {}, "jeep": {"fuel": 0.0}, "word": "diesel"},
		{"label": "seized engine", "state": {}, "jeep": {"engine": "seized"}, "word": "repair"},
		{"label": "moving jeep", "state": {}, "jeep": {"speed": 0.3}, "word": "Stop"},
	]
	for example: Dictionary in cases:
		var presenter = presenter_script.new()
		var state := snapshot("cranking", "start")
		var context := controls(true, "crank", 10.0)
		presenter.update(state, context, 0.016)
		state.jeep.engine = "stopped"
		state.controls.key = "on"
		state.merge(example.state, true)
		state.jeep.merge(example.jeep, true)
		context.auto_start = false
		var result: Dictionary = presenter.update(state, context, 0.016)
		check(result.ignition_stage == "failed" and result.notification_tone == "warning" and example.word in result.ignition_message,
			"an aborted start explains its actual %s" % example.label)
		check(result.notice == result.ignition_message and result.ignition_progress == 0.0,
			"a %s failure remains visible without unfinished progress" % example.label)
		result = presenter.update(state, context, 6.1)
		check(result.notice.is_empty() and result.ignition_stage != "failed", "a %s failure notification expires" % example.label)
	var presenter = presenter_script.new()
	var state := snapshot("stopped", "heat")
	var context := controls(true, "heat", 20.1)
	var result: Dictionary = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "failed" and "did not catch" in result.ignition_message and "I" in result.ignition_message,
		"an exhausted assisted-start budget offers a clear retry action")
	presenter.reset()
	state = snapshot("cranking", "start")
	state.jeep.glow = 0.2
	context = controls()
	presenter.update(state, context, 0.016)
	state.jeep.engine = "stopped"
	state.controls.key = "on"
	result = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "failed" and "Glow plugs" in result.ignition_message and "I" in result.ignition_message,
		"a cold failed manual crank explains preheating and assisted retry")
	presenter.reset()
	state = snapshot("stopped", "on")
	state.batteryConnected = false
	context = controls(true, "heat", 0.0)
	result = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "failed" and "Reconnect" in result.ignition_message,
		"a rejected attempt explains its blocker even before the starter can turn")

func verify_cancellation() -> void:
	var presenter = presenter_script.new()
	var state := snapshot("cranking", "start")
	var context := controls(true, "crank", 8.0)
	presenter.update(state, context, 0.016)
	presenter.user_cancelled()
	context.auto_start = false
	var result: Dictionary = presenter.update(state, context, 0.016)
	check(result.notification_tone == "info" and result.notice.is_empty() and result.ignition_stage == "off",
		"intentional cancellation clears the message while stale cranking telemetry settles")
	state.jeep.engine = "stopped"
	state.controls.key = "on"
	result = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "off" and result.notice.is_empty(), "settling after cancellation never creates a failure")
	context.auto_start = true
	context.auto_start_phase = "heat"
	context.auto_start_clock = 0.0
	state.controls.key = "heat"
	result = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "glow", "a later deliberate attempt starts normally after cancellation")
	presenter.reset()
	context = controls(true, "crank", 8.0)
	state = snapshot("cranking", "start")
	presenter.update(state, context, 0.016)
	state = snapshot("stopped", "off")
	context.auto_start = false
	result = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "off" and result.notice.is_empty(), "turning the key off is an intentional stop")
	state = snapshot("cranking", "start")
	context.auto_start = true
	presenter.update(state, context, 0.016)
	state.controls.stop = true
	context.auto_start = false
	state.jeep.engine = "stopped"
	state.controls.key = "on"
	result = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "off" and result.notice.is_empty(), "the diesel stop control does not create a failed-start warning")
	presenter.reset()
	state = snapshot("cranking", "start")
	context = controls(true, "crank", 8.0)
	presenter.update(state, context, 0.016)
	presenter.reset()
	result = presenter.update(snapshot(), controls(), 0.016)
	check(result.ignition_stage == "off" and result.notice.is_empty(), "resetting on exit discards an unfinished attempt")
	presenter.reset()
	state = snapshot("cranking", "start")
	context = controls(true, "crank", 8.0)
	presenter.update(state, context, 0.016)
	presenter.user_cancelled()
	context.auto_start = false
	presenter.update(state, context, 0.016)
	context.auto_start = true
	context.auto_start_clock = 0.0
	result = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "cranking", "a fresh assisted attempt can supersede cancellation before stale telemetry settles")

func verify_driving_hints() -> void:
	var presenter = presenter_script.new()
	var state := snapshot("running", "on")
	var context := controls()
	for example: Array in [["D", "W accelerates · S brakes · R selects reverse when stopped"],
		["R", "W backs up · S brakes · Stop, then select D for forward"], ["N", "Neutral · choose D/R"]]:
		context.drive_range = example[0]
		var result: Dictionary = presenter.update(state, context, 0.016)
		check(result.drive_range == example[0] and result.drive_hint == example[1], "automatic %s explains its actual pedal and direction behavior" % example[0])
	context.drive_range = "D"
	context.parking = true
	var result: Dictionary = presenter.update(state, context, 0.016)
	check("Parking brake" in result.drive_hint and "Space" in result.drive_hint and "release" in result.drive_hint,
		"parking brake guidance explains why a running jeep will not move")
	context.parking = false
	context.drive_mode = "manual"
	result = presenter.update(state, context, 0.016)
	check("1–4" in result.drive_hint and "Shift" in result.drive_hint, "manual mode explains gear selection and the clutch")
	context.dashboard_pointer = true
	result = presenter.update(state, context, 0.016)
	check(result.pointer_hint == "Hold Alt to use these controls · Tab opens full menu", "pointer guidance exposes the actual dashboard and full-menu bindings")

func verify_transfer_hints() -> void:
	var presenter = presenter_script.new()
	var state := snapshot("running", "on")
	var context := controls()
	var result: Dictionary = presenter.update(state, context, 0.016)
	check(result.transfer == "2H" and result.hubs == "free" and "2H road" in result.transfer_hint
		and "4H" in result.transfer_hint and "gravel" in result.transfer_hint and "mud" in result.transfer_hint
		and "4L" in result.transfer_hint and "steep" in result.transfer_hint,
		"transfer guidance explains each range without engaging it")
	check("get out" in result.transfer_hint and "lock both front hubs" in result.transfer_hint,
		"free hubs explain the outside preparation required for four-wheel drive")
	context.terrain = "mud"
	result = presenter.update(state, context, 0.016)
	check("consider 4H" in result.transfer_hint and result.transfer == "2H" and result.hubs == "free",
		"mud suggests four-wheel drive while preserving the selected range and hub state")
	state.jeep.transfer = "4H"
	state.jeep.hubs = "locked"
	context.terrain = "tar"
	result = presenter.update(state, context, 0.016)
	check(result.transfer == "4H" and result.hubs == "locked" and "use 2H" in result.transfer_hint,
		"four-wheel drive on road suggests a deliberate return to 2H")
	state.jeep.transfer = "N"
	result = presenter.update(state, context, 0.016)
	check(result.transfer == "N" and "Transfer neutral" in result.transfer_hint, "actual transfer neutral is reported honestly")

func verify_sparse_snapshots() -> void:
	var presenter = presenter_script.new()
	var state := snapshot("cranking", "start")
	var context := controls(true, "crank", 8.0)
	presenter.update(state, context, 0.016)
	context.connected = false
	var result: Dictionary = presenter.update(state, context, 0.016)
	check(result.ignition_stage == "off" and result.notice.is_empty() and result.notification_tone == "info",
		"disconnect discards an active attempt without a false failure")
	result = presenter.update(snapshot(), controls(), 0.016)
	check(result.ignition_stage == "off" and result.notice.is_empty(), "reconnect does not replay an abandoned attempt")
	for example: Dictionary in [{}, {"jeep": null, "controls": "old"}, {"jeep": {"glow": NAN, "engine": "future-value"}}]:
		result = presenter.update(example, {"connected": true, "drive_range": "unknown"}, NAN)
		for key: String in ["ignition_stage", "ignition_message", "notification_tone", "drive_hint", "transfer_hint", "pointer_hint", "drive_range", "transfer", "hubs", "notice"]:
			check(result.has(key) and result[key] is String, "sparse snapshots always provide string metadata: " + key)
		check(is_finite(result.ignition_progress) and result.ignition_progress >= 0.0 and result.ignition_progress <= 1.0,
			"sparse or nonfinite input cannot poison dashboard progress")
	state = snapshot("running", "on")
	context = controls()
	var before_state := state.duplicate(true)
	var before_context := context.duplicate(true)
	presenter.update(state, context, 0.016)
	check(state == before_state and context == before_context, "presenting feedback never changes bridge state or control requests")

func snapshot(engine: String = "stopped", key: String = "off") -> Dictionary:
	return {"jeep": {"engine": engine, "glow": 0.0, "fuel": 22.0, "charge": 49.5, "speed": 0.0,
		"coolant": 24.0, "transfer": "2H", "hubs": "free"}, "controls": {"key": key, "stop": false},
		"batteryConnected": true, "notice": ""}

func controls(auto_start: bool = false, phase: String = "heat", clock: float = 0.0) -> Dictionary:
	return {"connected": true, "auto_start": auto_start, "auto_start_phase": phase, "auto_start_clock": clock,
		"drive_mode": "automatic", "drive_range": "D", "parking": false, "terrain": "tar", "dashboard_pointer": false}

func finish() -> void:
	print("IGNITION_FEEDBACK_FAILURES ", failures)
	quit(0 if failures.is_empty() else 1)
