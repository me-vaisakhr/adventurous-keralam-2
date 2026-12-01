extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
	var scene := (load('res://main.tscn') as PackedScene).instantiate()
	root.add_child(scene)
	var ready_deadline := Time.get_ticks_msec()+15000
	while scene.state.is_empty() and Time.get_ticks_msec()<ready_deadline:await process_frame
	if scene.state.is_empty():
		push_error('Simulation did not become ready')
		scene.finish(1)
		return
	await process_frame
	scene.body_action('top');scene.body_action('door-left');scene.body_action('door-right')
	await create_timer(.5).timeout
	scene.body_action('windscreen')
	await create_timer(.5).timeout
	var v: Node3D = scene.jeep
	var frame: MeshInstance3D = v.nodes.windscreen_frame
	var faces := frame.mesh.get_faces()
	var gap := INF
	var samples := 0
	for k in range(0,faces.size(),3):
		var q: Vector3=(faces[k]+faces[k+1]+faces[k+2])/3
		var p: Vector3=v.nodes.body.to_local(frame.to_global(q))
		var y := -p.z
		if absf(p.x)>.54 or y<.50 or y>1.64:continue
		var t := clampf((y-.4897)/1.17,0,1)
		var w := .565+.029*t
		var h := 1.262-.014*t
		var r := .10-.035*t
		var skin := h+(.012-.006*t)*(1-pow(p.x/(w-r),2)) if absf(p.x)<=w-r else h-r+sqrt(maxf(0,r*r-pow(absf(p.x)-w+r,2)))
		gap=minf(gap,p.y-skin);samples+=1
	var ok: bool=scene.state.jeep.windscreen=='folded' and samples>0 and gap>.002
	scene.yaw=1.6;scene.pitch=.25;scene.distance=7
	scene.camera.attributes=null;scene.camera.projection=Camera3D.PROJECTION_ORTHOGONAL;scene.camera.size=3.8
	for child in scene.get_children():
		if child is CanvasLayer:child.visible=false
	await create_timer(1).timeout
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://studio-folded-screen.png'))
	print('FOLD_CHECK samples=',samples,' minimum_bonnet_clearance=',gap,' safe=',ok)
	scene.finish(0 if ok else 1)
