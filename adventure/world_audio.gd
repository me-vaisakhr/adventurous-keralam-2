extends Node

# Original CC0 recordings and provenance: adventure/assets/AUDIO-SOURCES.md.
# setup() loads once; tick() only tracks accepted animation and world travel.
const World = preload('res://scripts/test_world.gd')
const ROOT = 'res://adventure/assets/audio/'
const FILES = ['stone01.ogg', 'gravel.ogg', 'mud02.ogg', 'leaves01.ogg', 'leaves02.ogg']
const VOICE_COUNT = 2
const SILENT_DB = -80.0
const CONTACT_TRAVEL = 0.16
const WALK_LEFT = 0.50
const WALK_RIGHT = 0.96
const JOG_LEFT = 0.65
const JOG_RIGHT = 0.15
const PITCHES = [0.985, 1.015, 0.995, 1.005]
const GAINS = [-0.4, 0.0, -0.8, -0.2]

var horn: AudioStreamPlayer3D
var soundscape: Node
var voices: Array[AudioStreamPlayer3D] = []
var samples: Array[AudioStreamOggVorbis] = []
var roads: Array = []
var playback_enabled := false
var tracking := false
var previous_position := Vector3.ZERO
var previous_phase := 0.0
var previous_motion := ''
var travel := 0.0
var cooldown := 0.0
var next_voice := 0
var variation := 0

func setup(game) -> void:
	if not voices.is_empty():
		return
	if game.get("jeep") != null:
		horn = AudioStreamPlayer3D.new()
		var note:=load(ROOT+"jeep-horn.wav") as AudioStreamWAV
		if note:
			note.loop_mode=AudioStreamWAV.LOOP_FORWARD
			note.loop_begin=note.mix_rate/2
			note.loop_end=note.mix_rate
			horn.stream=note
		horn.name="Horn"
		game.jeep.nodes.body.add_child(horn)
		horn.position=Vector3(0,.8,-1.45)
		horn.unit_size=7.
		horn.max_distance=85.
		horn.volume_db=-6.
	if game.get("weather") != null:
		soundscape = preload("res://adventure/village_soundscape.gd").new()
		add_child(soundscape)
		soundscape.setup(game)
	roads = World.config().roads
	playback_enabled = DisplayServer.get_name() != 'headless'
	for filename in FILES:
		var stream := load(ROOT + filename) as AudioStreamOggVorbis
		if stream != null:
			stream.resource_name = filename
			stream.loop = false
		samples.append(stream)
	for index in range(VOICE_COUNT):
		var voice := AudioStreamPlayer3D.new()
		voice.name = 'Footstep' + str(index + 1)
		voice.volume_db = SILENT_DB
		voice.max_polyphony = 1
		voice.max_distance = 22.0
		voice.unit_size = 3.0
		voice.panning_strength = 0.45
		add_child(voice)
		voice.top_level = true
		voices.append(voice)

func tick(game, dt: float) -> void:
	if voices.is_empty():
		return
	if not is_instance_valid(game.walker) or not is_instance_valid(game.person):
		stop_all()
		return
	if soundscape:
		soundscape.tick(dt)
	var honking:bool=horn != null and game.policy.mode==game.policy.Mode.DRIVING and game.is_held(KEY_H) and game.focused and game.connected and not game.menu_open and not game.dashboard_pointer and not game.adventure_hud.is_map_open() and not game.sound.muted and game.state.get("batteryConnected",true) and game.state.jeep.charge>1.
	if honking and not horn.playing and horn.stream:horn.play()
	elif horn and not honking and horn.playing:horn.stop()
	var walker: CharacterBody3D = game.walker
	var motion: String = game.person.motion
	var phase := fposmod(float(game.person.phase), 1.0)
	var position_world := walker.global_position
	var speed := Vector2(walker.velocity.x, walker.velocity.z).length()
	if not game.policy.is_on_foot() or not walker.is_on_floor() or game.menu_open or not game.focused or game.sound.muted or game.adventure_hud.is_map_open() or get_tree().paused or (motion != 'Walk' and motion != 'Jog') or speed < 0.16 or dt <= 0 or dt > 0.25:
		stop_all()
		return
	if not tracking or motion != previous_motion:
		_anchor(position_world, phase, motion)
		return
	var distance := Vector2(position_world.x - previous_position.x, position_world.z - previous_position.z).length()
	if distance > maxf(0.75, speed * dt * 3.0 + 0.15):
		stop_all()
		_anchor(position_world, phase, motion)
		return
	travel = minf(travel + distance, 1.6)
	cooldown = maxf(0.0, cooldown - dt)
	var left_contact := JOG_LEFT if motion == 'Jog' else WALK_LEFT
	var right_contact := JOG_RIGHT if motion == 'Jog' else WALK_RIGHT
	var left := _crossed(previous_phase, phase, left_contact)
	var right := _crossed(previous_phase, phase, right_contact)
	if (left or right) and travel >= CONTACT_TRAVEL and cooldown <= 0.0:
		_play_step(walker, left, bool(game.state.get('wet', false)), motion == 'Jog')
		travel = 0.0
		cooldown = 0.20
	previous_position = position_world
	previous_phase = phase

func _anchor(position_world: Vector3, phase: float, motion: String) -> void:
	tracking = true
	previous_position = position_world
	previous_phase = phase
	previous_motion = motion
	travel = 0.0
	cooldown = 0.0

func _crossed(before: float, after: float, contact: float) -> bool:
	if after >= before:
		return before < contact and after >= contact
	return before < contact or after >= contact

func _surface(position_world: Vector3, wet: bool) -> int:
	var material:=World.Chunks.material_at(position_world.x,position_world.z)
	if material=="laterite":return 1
	if material=="mud":return 2
	# Road build order places laterite and mud above tar at junctions.
	for index in range(roads.size() - 1, -1, -1):
		var road: Dictionary = roads[index]
		if World.road_distance(position_world.x, position_world.z, road) <= float(road.width) * 0.5:
			match String(road.surface):
				'tar': return 0
				'laterite': return 1
				'mud': return 2
	return 2 if wet else 3 + variation % 2

func _play_step(walker: CharacterBody3D, left: bool, wet: bool, jogging: bool) -> void:
	var sample_index := _surface(walker.global_position, wet)
	var stream := samples[sample_index]
	if stream == null:
		return
	var voice := voices[next_voice]
	voice.stop()
	voice.stream = stream
	voice.global_position = walker.global_position + walker.global_basis * Vector3(0.10 if left else -0.10, 0.06, 0.08)
	voice.pitch_scale = PITCHES[variation]
	voice.volume_db = -25.0 + (1.5 if jogging else 0.0) + GAINS[variation] - (1.0 if sample_index >= 2 else 0.0)
	if playback_enabled:
		voice.play()
	next_voice = (next_voice + 1) % VOICE_COUNT
	variation = (variation + 1) % PITCHES.size()

func stop_all() -> void:
	for voice in voices:
		if voice.playing:
			voice.stop()
		voice.volume_db = SILENT_DB
	tracking = false
	travel = 0.0
	cooldown = 0.0

func _notification(what: int) -> void:
	if what == NOTIFICATION_PAUSED or what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		stop_all()
