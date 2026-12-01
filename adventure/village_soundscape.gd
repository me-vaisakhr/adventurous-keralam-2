extends Node

const ROOT := "res://adventure/assets/audio/village/"
const BUS := &"Village Life"
const EFFECT_GAINS := {"open": -7.0, "close": -7.0, "gate": -6.0, "dip": -6.0, "pour": -6.0}

var game: Node
var day_bed:=AudioStreamPlayer.new()
var effects := {}
var voices: Array[AudioStreamPlayer3D] = []
var next_voice := 0
var bus_index := -1

func setup(host: Node) -> void:
	game = host
	add_to_group("village_soundscape")
	bus_index = AudioServer.get_bus_index(BUS)
	if bus_index < 0:
		AudioServer.add_bus()
		bus_index = AudioServer.bus_count - 1
		AudioServer.set_bus_name(bus_index, BUS)
	AudioServer.set_bus_mute(bus_index, true)
	day_bed.stream=preload("res://adventure/assets/audio/village/day.ogg")
	day_bed.stream.loop=true
	day_bed.name="Day"
	day_bed.bus=BUS
	day_bed.volume_linear=0.
	add_child(day_bed)
	for clip in EFFECT_GAINS:
		var path := ROOT + str(clip) + ".wav"
		effects[clip] = load(path) if ResourceLoader.exists(path) else AudioStreamWAV.load_from_file(path)
	for i in 3:
		var voice := AudioStreamPlayer3D.new()
		voice.name = "HouseholdSound%d" % i
		voice.bus = BUS
		voice.unit_size = 2.5
		voice.max_distance = 25.
		add_child(voice)
		voices.append(voice)

func _audible() -> bool:
	return game.focused and not game.sound.muted and not game.menu_open and not game.adventure_hud.is_map_open() and not get_tree().paused

func tick(dt: float) -> void:
	var audible := _audible()
	AudioServer.set_bus_mute(bus_index, not audible)
	if not audible:
		silence()
		return
	var hour: float = game.weather.hour(game.scenery.life.days)
	var daylight := smoothstep(5.2, 6.8, hour) * (1.0 - smoothstep(17.2, 19.0, hour))
	var clear := 1.0 - smoothstep(0.08, 0.65, game.weather.rain)
	var gain:=lerpf(day_bed.volume_linear,.23*daylight*clear,1.-exp(-dt*1.25))
	day_bed.volume_linear=gain
	if gain>.001 and not day_bed.playing:day_bed.play()
	elif gain<=.001 and day_bed.playing:day_bed.stop()

func play_fixture(clip: String, at: Vector3) -> void:
	if not _audible() or not effects.has(clip):
		return
	var voice := voices[next_voice]
	next_voice = (next_voice + 1) % voices.size()
	voice.stop()
	voice.global_position = at
	voice.stream = effects[clip]
	voice.volume_db = EFFECT_GAINS[clip]
	voice.play()

func silence() -> void:
	day_bed.stop()
	day_bed.volume_linear=0.
	for voice in voices:
		voice.stop()

func _notification(what: int) -> void:
	if what in [NOTIFICATION_PAUSED, NOTIFICATION_APPLICATION_FOCUS_OUT] and bus_index >= 0:
		AudioServer.set_bus_mute(bus_index, true)
		silence()
