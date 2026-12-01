extends SceneTree
func _initialize() -> void: call_deferred('run')
func run() -> void:
	var scene := (load('res://main.tscn') as PackedScene).instantiate()
	root.add_child(scene)
	await create_timer(2).timeout
	scene.begin_start()
	await create_timer(12).timeout
	print('START_BUTTON_ENGINE ',scene.state.jeep.engine,' glow=',scene.state.jeep.glow,' key=',scene.state.controls.key)
	var ok: bool = scene.state.jeep.engine=='running'
	if not ok: push_error('Assisted start failed to hold crank after glow heating')
	scene.finish(0 if ok else 1)
