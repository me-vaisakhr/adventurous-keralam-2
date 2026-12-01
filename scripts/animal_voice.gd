extends RefCounted

const ROOT := "res://assets/audio/animals/"
# Recorded calls, gain at reference distance, reference distance, audible range, source height.
const VOICES := {
	"dog": [["bark1", "bark2", "bark3"], -6.0, 5.0, 65.0, 0.55],
	"cat": [["meow1", "meow2"], -12.0, 2.4, 22.0, 0.30],
	"hen": [["cluck1", "cluck2", "cluck3"], -13.0, 2.8, 23.0, 0.30],
	"rooster_alarm": [["cluck1","cluck2"], -7.0, 4.5, 44.0, 0.50],
	"rooster": [["crow"], -5.0, 6.0, 85.0, 0.50],
	"cow": [["low"], -4.0, 8.0, 60.0, 1.30],
	"ox": [["low"], -4.0, 8.0, 65.0, 1.35],
	"calf": [["calf"], -7.0, 5.0, 38.0, 0.75]
}

static var _streams := {}
static var _random := RandomNumberGenerator.new()

static func play(actor: Node3D, species: String) -> bool:
	if not is_instance_valid(actor) or not actor.is_inside_tree():
		return false
	if species.begins_with("hen_"):
		species = "hen"
	elif species == "cattle":
		species = "cow"
	if not VOICES.has(species):
		return false
	var village_bus := AudioServer.get_bus_index(&"Village Life")
	if village_bus >= 0 and AudioServer.is_bus_mute(village_bus):
		return false
	var voice := actor.get_node_or_null("AlarmVoice" if species=="rooster_alarm" else "AnimalVoice") as AudioStreamPlayer3D
	if voice and voice.playing:
		return false
	var profile: Array = VOICES[species]
	var clips: Array = profile[0]
	var clip: String = clips[_random.randi_range(0, clips.size() - 1)]
	if not _streams.has(clip):
		var path := ROOT + clip + ".wav"
		# Source checkouts can run directly before the editor's first import.
		var stream := (load(path) as AudioStreamWAV) if ResourceLoader.exists(path) else AudioStreamWAV.load_from_file(path)
		if stream == null:
			return false
		_streams[clip] = stream
	if voice == null:
		voice = AudioStreamPlayer3D.new()
		voice.name = "AlarmVoice" if species=="rooster_alarm" else "AnimalVoice"
		actor.add_child(voice)
	if village_bus >= 0:
		voice.bus = &"Village Life"
	voice.stream = _streams[clip]
	voice.volume_db = profile[1] + _random.randf_range(-1.0, 0.5)
	voice.unit_size = profile[2]
	voice.max_distance = profile[3]
	voice.position.y = profile[4]
	voice.pitch_scale = _random.randf_range(0.96, 1.04)
	if species=="rooster_alarm": voice.pitch_scale *= 1.16
	if species == "ox":
		voice.pitch_scale *= 0.84
	voice.play()
	return true
