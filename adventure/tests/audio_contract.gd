extends SceneTree

const AUDIO_PATH = 'res://adventure/world_audio.gd'
const SOURCES_PATH = 'res://adventure/assets/AUDIO-SOURCES.md'
const SAMPLES_PATH = 'res://adventure/assets/audio'
const ORIGINALS = {
	'stone01.ogg': '99b04d784eb6b531777a64fb0e319f104eb7cdd6b625c1fac68f511605930a2c',
	'gravel.ogg': '34e6057ec1581b5cb8802e4942952b00b1dac235bfcb0ed8cff0ceb15a3ebbbf',
	'mud02.ogg': '354682c2cb340cd787d892d31beb87c45dda94ca6e8363b16828ab2f1d129b82',
	'leaves01.ogg': '93b3bbcd06380eec54335d1869924db6ff2cc6c1cb103502133d78484c5ca836',
	'leaves02.ogg': '477c35bfd3f740915b24f93cb66364523217692d2749057f9b8be162eb8209f4'
}
const ControlState = preload('res://adventure/control_state.gd')

class MockPerson extends Node3D:
	var motion := 'Walk'
	var phase := 0.40

class MockSound extends RefCounted:
	var muted := false

class MockHUD extends Node:
	var map_open := false
	func is_map_open() -> bool:
		return map_open

class MockGame extends Node3D:
	var walker: CharacterBody3D
	var person: MockPerson
	var policy = ControlState.new()
	var adventure_hud: MockHUD
	var sound = MockSound.new()
	var state := {'wet': false}
	var menu_open := false
	var focused := true

var failures: Array[String] = []
var checks := 0
var game: MockGame
var audio: Node

func _initialize() -> void:
	call_deferred('run')

func check(condition: bool, label: String) -> void:
	checks += 1
	print(('PASS ' if condition else 'FAIL ') + label)
	if not condition:
		failures.append(label)

func run() -> void:
	check(FileAccess.file_exists(AUDIO_PATH), 'recorded adventure audio controller exists')
	check(FileAccess.file_exists(SOURCES_PATH), 'recordings carry source and license credits')
	check(DirAccess.dir_exists_absolute(SAMPLES_PATH), 'recorded footstep assets are present')
	if not failures.is_empty():
		finish()
		return
	var script = load(AUDIO_PATH)
	check(script != null and script.can_instantiate(), 'audio controller is a valid native Godot script')
	for filename in ORIGINALS:
		var path: String = SAMPLES_PATH + '/' + filename
		check(FileAccess.get_sha256(path) == ORIGINALS[filename], 'original CC0 recording is intact: ' + filename)
		var sample := AudioStreamOggVorbis.load_from_file(path)
		check(sample != null and sample.get_length() > 0.2 and sample.get_length() < 0.8, 'recorded clip decodes and stays brief: ' + filename)
	if not failures.is_empty():
		finish()
		return
	audio = script.new()
	check(audio.has_method('setup') and audio.has_method('tick') and audio.has_method('stop_all'), 'audio exposes setup, tick, and immediate silence')
	if not failures.is_empty():
		audio.free()
		finish()
		return
	await make_game()
	game.add_child(audio)
	audio.setup(game)
	await test_contacts_and_surfaces()
	await test_silence()
	test_budget()
	game.free()
	finish()

func make_game() -> void:
	game = MockGame.new()
	root.add_child(game)
	var floor_body := StaticBody3D.new()
	var floor_shape := CollisionShape3D.new()
	var floor_box := BoxShape3D.new()
	floor_box.size = Vector3(500, 0.2, 400)
	floor_shape.shape = floor_box
	floor_body.position = Vector3(70, -0.1, 30)
	floor_body.add_child(floor_shape)
	game.add_child(floor_body)
	game.walker = CharacterBody3D.new()
	var collider := CollisionShape3D.new()
	var capsule := CapsuleShape3D.new()
	capsule.radius = 0.22
	capsule.height = 1.6
	collider.position.y = 0.8
	collider.shape = capsule
	game.walker.add_child(collider)
	game.add_child(game.walker)
	game.person = MockPerson.new()
	game.walker.add_child(game.person)
	game.adventure_hud = MockHUD.new()
	game.add_child(game.adventure_hud)
	await ground_at(Vector3.ZERO)
	check(game.walker.is_on_floor(), 'test walker has real native floor contact')

func ground_at(position_world: Vector3) -> void:
	game.walker.global_position = position_world + Vector3(0, 0.015, 0)
	for frame in range(3):
		await physics_frame
		game.walker.velocity = Vector3(0, -2, 0)
		game.walker.move_and_slide()
	game.walker.velocity = Vector3(1.45, 0, 0)

func cue(phase: float, distance: float = 0.20, dt: float = 0.12) -> void:
	game.walker.position.x += distance
	game.person.phase = phase
	audio.tick(game, dt)

func voices() -> Array[AudioStreamPlayer3D]:
	var result: Array[AudioStreamPlayer3D] = []
	for child in audio.get_children():
		if child is AudioStreamPlayer3D:
			result.append(child)
	return result

func armed_voices() -> int:
	var result := 0
	for voice in voices():
		if voice.volume_db > -60:
			result += 1
	return result

func latest_sample() -> String:
	for voice in voices():
		if voice.volume_db > -60 and voice.stream != null:
			return voice.stream.resource_name
	return ''

func prime(phase: float = 0.40) -> void:
	audio.stop_all()
	game.person.phase = phase
	audio.tick(game, 1.0 / 60.0)

func test_contacts_and_surfaces() -> void:
	check(voices().size() == 2, 'two spatial voices bound overlapping footstep tails')
	if voices().size() != 2:
		return
	for voice in voices():
		check(voice.max_polyphony == 1 and voice.max_distance <= 24 and voice.unit_size <= 4, 'each footstep voice is local and monophonic')
	prime()
	cue(0.46)
	check(armed_voices() == 0, 'movement between foot contacts does not make noise')
	cue(0.52)
	check(armed_voices() == 1 and latest_sample() == 'stone01.ogg', 'left walking contact uses recorded stone on tar')
	var first_position := Vector3.ZERO
	for voice in voices():
		if voice.volume_db > -60:
			first_position = voice.global_position
	cue(0.90, 0.5, 0.20)
	cue(0.98)
	check(armed_voices() == 2, 'the opposite foot uses a second voice at its next contact')
	var different_positions := voices()[0].global_position.distance_to(voices()[1].global_position) > 0.1
	check(different_positions and first_position.distance_to(game.walker.global_position) < 1.1, 'contacts follow the person at distinct foot positions')
	for voice in voices():
		check(voice.volume_db <= -22 and voice.volume_db >= -30, 'recorded footsteps keep a restrained near-camera gain')
	prime(0.90)
	cue(0.03)
	check(armed_voices() == 1, 'right foot contact survives motion phase wrapping')
	prime()
	cue(0.52, 0.0)
	check(armed_voices() == 0, 'animation phase alone cannot play a step without real travel')
	prime()
	cue(0.52, 30.0)
	check(armed_voices() == 0, 'teleports cannot produce a stray footstep')
	await ground_at(Vector3(35, 0, 25))
	prime()
	cue(0.52)
	check(latest_sample() == 'gravel.ogg', 'laterite road chooses a recorded gravel contact')
	await ground_at(Vector3(85.1852, 0, 27.8519))
	prime()
	cue(0.52)
	check(latest_sample() == 'mud02.ogg', 'monsoon track chooses the recorded mud contact')
	await ground_at(Vector3(10, 0, 15))
	prime()
	cue(0.52)
	check(latest_sample().begins_with('leaves'), 'dry off-road ground uses recorded leaf litter')
	game.state.wet = true
	prime()
	cue(0.52)
	check(latest_sample() == 'mud02.ogg', 'wet off-road ground uses the recorded mud contact')
	game.state.wet = false
	game.person.motion = 'Jog'
	game.walker.velocity.x = 3.6
	prime(0.10)
	cue(0.18, 0.30)
	check(armed_voices() == 1, 'jogging follows its own recorded motion foot contact')
	game.person.motion = 'Walk'
	game.walker.velocity.x = 1.45

func test_silence() -> void:
	for mode in [ControlState.Mode.ENTERING, ControlState.Mode.DRIVING, ControlState.Mode.EXITING, ControlState.Mode.SERVICE]:
		game.policy.mode = ControlState.Mode.FOOT
		prime()
		cue(0.52)
		game.policy.mode = mode
		cue(0.98)
		check(armed_voices() == 0, 'seating, vehicle use and service immediately silence footsteps: ' + str(mode))
	game.policy.mode = ControlState.Mode.FOOT
	for reason in ['menu', 'map', 'focus', 'mute', 'pause', 'standing', 'chair', 'still']:
		prime()
		cue(0.52)
		match reason:
			'menu': game.menu_open = true
			'map': game.adventure_hud.map_open = true
			'focus': game.focused = false
			'mute': game.sound.muted = true
			'pause': paused = true
			'standing': game.person.motion = 'Standing'
			'chair': game.person.motion = 'Chair'
			'still': game.walker.velocity.x = 0
		cue(0.98)
		check(armed_voices() == 0, 'footstep tails and new contacts stay silent during ' + reason)
		game.menu_open = false
		game.adventure_hud.map_open = false
		game.focused = true
		game.sound.muted = false
		paused = false
		game.person.motion = 'Walk'
		game.walker.velocity.x = 1.45
		cue(0.03)
		check(armed_voices() == 0, 'resuming ' + reason + ' does not replay a missed contact')
	prime()
	cue(0.52)
	game.walker.position.y += 4
	await physics_frame
	game.walker.velocity = Vector3(1.45, -1, 0)
	game.walker.move_and_slide()
	check(not game.walker.is_on_floor(), 'airborne test has no floor contact')
	cue(0.98)
	check(armed_voices() == 0, 'airborne movement is silent')
	await ground_at(Vector3.ZERO)
	prime()
	cue(0.52)
	check(armed_voices() == 1, 'a new grounded contact can sound after silence')
	audio.stop_all()
	check(armed_voices() == 0, 'explicit stop_all clears all voices immediately')

func test_budget() -> void:
	var initial_ids: Array[int] = []
	for voice in voices():
		initial_ids.append(voice.get_instance_id())
	audio.setup(game)
	check(voices().size() == initial_ids.size(), 'repeated setup never adds more voices')
	game.person.motion = 'Walk'
	game.walker.velocity.x = 1.45
	prime()
	for step in range(200):
		cue(0.52, 0.3, 0.24)
		cue(0.98, 0.3, 0.24)
		cue(0.40, 0.3, 0.24)
	check(voices().size() == 2, 'sustained travel retains a fixed two-voice budget')
	var sample_ids: Array[int] = []
	for voice in voices():
		check(initial_ids.has(voice.get_instance_id()), 'sustained travel reuses the original spatial players')
		check(not voice.playing, 'headless contract does not start audio playback')
		if voice.stream != null:
			sample_ids.append(voice.stream.get_instance_id())
	prime()
	cue(0.52)
	for voice in voices():
		if voice.volume_db > -60:
			check(sample_ids.has(voice.stream.get_instance_id()), 'recorded streams are cached across contacts')

func finish() -> void:
	print('ADVENTURE_AUDIO_CHECKS ', checks)
	print('ADVENTURE_AUDIO_FAILURES ', failures)
	quit(0 if failures.is_empty() else 1)
