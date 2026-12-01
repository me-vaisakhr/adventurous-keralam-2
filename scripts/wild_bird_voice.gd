extends RefCounted

const ROOT := "res://assets/audio/wild_birds/"
const BUS := &"Village Life"
# Gain in dB, reference distance in metres, maximum audible range in metres.
const VOICES := {
	"crow": Vector3(-5, 6, 65),
	"parrot": Vector3(-7, 5, 52),
	"myna": Vector3(-8, 4, 42),
	"kingfisher": Vector3(-6, 6, 60),
	"woodpecker": Vector3(-7, 5, 50),
	"pigeon": Vector3(-10, 3, 23),
	"kuyil": Vector3(-4, 8, 85),
}

static var _streams: Dictionary = {}

static func play(actor: Node3D, id: String) -> bool:
	if not is_instance_valid(actor) or not actor.is_inside_tree() or not VOICES.has(id):
		return false
	var bus_index := AudioServer.get_bus_index(BUS)
	if bus_index >= 0 and AudioServer.is_bus_mute(bus_index):
		return false
	var voice := actor.get_node_or_null("BirdVoice") as AudioStreamPlayer3D
	if voice and voice.playing:
		return false
	if not _streams.has(id):
		var path := ROOT + id + ".wav"
		var stream := (load(path) as AudioStreamWAV) if ResourceLoader.exists(path) else AudioStreamWAV.load_from_file(path)
		if stream == null:
			return false
		_streams[id] = stream
	if voice == null:
		voice = AudioStreamPlayer3D.new()
		voice.name = "BirdVoice"
		actor.add_child(voice)
	voice.bus = BUS if bus_index >= 0 else &"Master"
	voice.stream = _streams[id]
	var profile: Vector3 = VOICES[id]
	voice.volume_db = profile.x
	voice.unit_size = profile.y
	voice.max_distance = profile.z
	voice.play()
	return true
