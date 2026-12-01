extends RefCounted
## Presents bridge telemetry without sending input or retaining a snapshot.
## Reset when leaving the seat; call user_cancelled before cancelling a start.

const EVENT_SECONDS := 6.0
const START_LIMIT_SECONDS := 20.0
# The Jeep diesel needs more than 30% of its full-voltage threshold of 5 A·h.
const MIN_CRANK_CHARGE := 1.5
const POINTER_HINT := "Hold Alt to use these controls · Tab opens full menu"
const OFF_MESSAGE := "Engine off · press I to preheat and start."

var _has_snapshot := false
var _previous_engine := "stopped"
var _previous_auto_start := false
var _previous_activity := false
var _attempt_observed := false
var _crank_observed := false
var _attempt_failed := false
var _cancelled_until_idle := false
var _cranking_clock := 0.0
var _event_kind := ""
var _event_message := ""
var _event_remaining := 0.0

func reset() -> void:
	_has_snapshot = false
	_previous_engine = "stopped"
	_previous_auto_start = false
	_previous_activity = false
	_attempt_observed = false
	_crank_observed = false
	_attempt_failed = false
	_cancelled_until_idle = false
	_cranking_clock = 0.0
	_clear_event()

func user_cancelled() -> void:
	_attempt_observed = false
	_crank_observed = false
	_attempt_failed = false
	_cancelled_until_idle = true
	_clear_event()

func update(state: Dictionary, context: Dictionary, dt: float) -> Dictionary:
	var jeep := _dictionary(state.get("jeep"))
	var inputs := _dictionary(state.get("controls"))
	var engine := _choice(jeep.get("engine"), ["stopped", "cranking", "running", "seized"], "stopped")
	var key := _choice(inputs.get("key"), ["off", "on", "heat", "start"], "off")
	var drive_range := _choice(context.get("drive_range"), ["D", "N", "R"], "D", true)
	var transfer := _choice(jeep.get("transfer"), ["2H", "4H", "N", "4L"], "2H", true)
	var hubs := _choice(jeep.get("hubs"), ["free", "locked"], "free")
	var result := {"ignition_stage": "off", "ignition_message": OFF_MESSAGE, "ignition_progress": 0.0,
		"notification_tone": "info", "notice": "", "drive_hint": OFF_MESSAGE,
		"transfer_hint": _transfer_hint(transfer, hubs, str(context.get("terrain", "tar"))),
		"pointer_hint": POINTER_HINT, "drive_range": drive_range, "transfer": transfer, "hubs": hubs}
	if not bool(context.get("connected", false)) or jeep.is_empty():
		reset()
		if not bool(context.get("connected", false)):
			result.ignition_message = "Connecting to the jeep…"
			result.drive_hint = result.ignition_message
		return result

	var elapsed := maxf(0.0, _number(dt))
	_event_remaining = maxf(0.0, _event_remaining - elapsed)
	if _event_remaining == 0.0:
		_clear_event()
	if engine != "running" and _event_kind == "success":
		_clear_event()
	var auto_start := bool(context.get("auto_start", false))
	var phase := str(context.get("auto_start_phase", "heat")).to_lower()
	var activity := auto_start or key in ["heat", "start"] or engine == "cranking"
	var cranking := engine == "cranking" or key == "start" or (auto_start and phase == "crank")
	var clock := maxf(0.0, _number(context.get("auto_start_clock")))
	_cranking_clock = _cranking_clock + elapsed if cranking else 0.0
	if auto_start and not _previous_auto_start:
		_cancelled_until_idle = false
	var intentional_stop := bool(inputs.get("stop", false)) or (key == "off" and not auto_start and not activity)
	if intentional_stop:
		_clear_event()
		if _attempt_observed or _previous_activity:
			_cancelled_until_idle = true
	var cancelled := _cancelled_until_idle or bool(inputs.get("stop", false))
	if cancelled:
		_attempt_observed = false
		_crank_observed = false
		_attempt_failed = false
		_clear_event()
		if not activity:
			_cancelled_until_idle = false

	if engine == "running":
		if not cancelled and _has_snapshot and _previous_engine != "running":
			_event("success", "Diesel running · ready to drive.")
		elif _event_kind == "warning":
			_clear_event()
		_attempt_observed = false
		_crank_observed = false
		_attempt_failed = false
		result.ignition_stage = "running"
		result.ignition_message = "Diesel running · ready to drive."
		if absf(_number(jeep.get("speed")))<.5 and _number(inputs.get("throttle"))>.15:
			for tyre in _dictionary(jeep.get("wheels")).values():
				if _number(tyre.get("load"))>80. and absf(_number(tyre.get("spin")))*.35>1.5:
					result.ignition_message = "Wheelspin · ease off and reverse onto firmer ground."
					break
	elif not cancelled:
		var new_attempt := (activity and not _previous_activity) or (auto_start and not _previous_auto_start)
		if new_attempt:
			_attempt_failed = false
			_crank_observed = false
			_clear_event()
		if activity and not _attempt_failed:
			_attempt_observed = true
			_crank_observed = _crank_observed or cranking
		var assisted_ended := _previous_auto_start and not auto_start
		if _attempt_observed and not _attempt_failed:
			var reason := _blocked_reason(state, jeep, clock, auto_start or assisted_ended)
			if reason.is_empty() and ((not activity and _crank_observed) or assisted_ended):
				reason = "Glow plugs were cold · press I to preheat and start." if _number(jeep.get("glow")) <= 0.7 and _number(jeep.get("coolant")) <= 55.0 else "Diesel did not catch · press I to retry."
			if not reason.is_empty():
				_event("warning", reason)
				_attempt_failed = true
				_attempt_observed = false
				_crank_observed = false
			elif not activity:
				_attempt_observed = false
				_crank_observed = false
		if _event_kind == "warning":
			result.ignition_stage = "failed"
			result.ignition_message = _event_message
		elif engine == "seized":
			result.ignition_stage = "seized"
			result.ignition_message = "Engine seized · recover and repair at the workshop."
			result.notification_tone = "warning"
		elif activity and not _attempt_failed:
			if cranking:
				result.ignition_stage = "cranking"
				result.ignition_message = "Starter turning · wait for the diesel to catch."
				# Elapsed start budget, not a prediction of when the engine will fire.
				result.ignition_progress = clampf((clock if auto_start else _cranking_clock) / START_LIMIT_SECONDS, 0.0, 1.0)
			else:
				var glow := clampf(_number(jeep.get("glow")), 0.0, 1.0)
				result.ignition_stage = "glow"
				result.ignition_progress = glow
				result.ignition_message = "Glow plugs warming · %d%% · %s" % [roundi(glow * 100.0), "starter follows automatically" if auto_start else "keep heating, then hold K to crank"]

	if _event_remaining > 0.0:
		result.notification_tone = _event_kind
		result.notice = _event_message
	elif result.ignition_stage in ["glow", "cranking"]:
		result.notice = result.ignition_message
	result.drive_hint = _drive_hint(result.ignition_stage, drive_range, context)
	_remember(engine, auto_start, activity)
	return result

func _blocked_reason(state: Dictionary, jeep: Dictionary, clock: float, assisted: bool) -> String:
	if str(jeep.get("engine", "")) == "seized":
		return "Engine seized · recover and repair at the workshop."
	if absf(_number(jeep.get("speed"))) > 0.2:
		return "Stop the jeep, then press I to restart."
	if not bool(state.get("batteryConnected", true)):
		return "Reconnect the battery under the bonnet, then press I to start."
	if jeep.has("charge") and _number(jeep.charge, 55.0) <= MIN_CRANK_CHARGE:
		return "Start failed · battery too low. Recover at the workshop, then press I."
	if jeep.has("fuel") and _number(jeep.fuel, 45.0) <= 0.0:
		return "No diesel · refuel at the fuel cap, then press I."
	if assisted and clock > START_LIMIT_SECONDS:
		return "Diesel did not catch · press I to preheat and retry."
	return ""

func _drive_hint(stage: String, drive_range: String, context: Dictionary) -> String:
	if stage in ["glow", "cranking"]:
		return "Starting diesel · wait for it to catch · I cancels"
	if stage == "seized":
		return "Recover and repair the engine at the workshop."
	if stage == "failed":
		return "Engine off · follow the start message, then press I to retry."
	if stage != "running":
		return OFF_MESSAGE
	var hint := "W accelerates · S brakes · R selects reverse when stopped"
	if str(context.get("drive_mode", "automatic")).to_lower() == "manual":
		hint = "1–4 select gears · Shift clutch · W accelerates · S brakes"
	elif drive_range == "R":
		hint = "W backs up · S brakes · Stop, then select D for forward"
	elif drive_range == "N":
		hint = "Neutral · choose D/R"
	if bool(context.get("parking", false)):
		hint = "Parking brake on · Space releases it\n" + hint
	return hint

func _transfer_hint(transfer: String, hubs: String, terrain: String) -> String:
	var hint := "2H road · 4H loose / wet gravel / mud\n4L slow steep / deep mud\n"
	if transfer == "N":
		hint += "Transfer neutral · stop and select a range. "
	elif terrain.to_lower() == "tar" and transfer in ["4H", "4L"]:
		hint += "On road, stop and use 2H. "
	elif terrain.to_lower() in ["laterite", "mud", "grass"] and transfer == "2H":
		hint += "On loose ground, consider 4H. "
	if hubs != "locked":
		hint += "For 4H/4L: stop, get out and lock both front hubs."
	else:
		hint += "Stop before changing transfer range."
	return hint

func _remember(engine: String, auto_start: bool, activity: bool) -> void:
	_has_snapshot = true
	_previous_engine = engine
	_previous_auto_start = auto_start
	_previous_activity = activity

func _event(kind: String, message: String) -> void:
	_event_kind = kind
	_event_message = message
	_event_remaining = EVENT_SECONDS

func _clear_event() -> void:
	_event_kind = ""
	_event_message = ""
	_event_remaining = 0.0

func _dictionary(value: Variant) -> Dictionary:
	return value if value is Dictionary else {}

func _number(value: Variant, fallback: float = 0.0) -> float:
	if value is int or value is float:
		var number := float(value)
		if is_finite(number):
			return number
	return fallback

func _choice(value: Variant, choices: Array, fallback: String, upper: bool = false) -> String:
	var choice := str(value).strip_edges()
	choice = choice.to_upper() if upper else choice.to_lower()
	return choice if choice in choices else fallback
