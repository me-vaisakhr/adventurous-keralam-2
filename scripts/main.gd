extends Node3D

const Scenery = preload('res://scripts/scenery.gd')
const JeepVisual = preload('res://scripts/jeep_visual.gd')
var scenery: Node3D
var jeep: Node3D
var camera: Camera3D
var browser_simulation: JavaScriptObject
var peer := StreamPeerTCP.new()
var child_pid := -1
var port := 0
var state: Dictionary = {}
var presentation_state: Dictionary = {}
var pending := ''
var snapshots=preload('res://scripts/snapshot_buffer.gd').new()
var recovery_pending := false
var recovery_baseline := 0
var recovery_retry := 0.0
var scenery_sent := false
var connected := false
var elapsed := 0.0
var received_at := 0.0
var send_clock := 0.0
var retry_clock := 0.0
var cam_mode := 0
var yaw := 0.85
var pitch := 0.40
var distance := 10.5
var key_on := false
var gear := 'N'
var drive_mode := 'automatic'
var drive_range := 'D'
var parking_button:Button
var touch_controls:Control
var gear_mode_selector:OptionButton
var automatic_gears=preload('res://scripts/automatic_gears.gd').new()
var pose_samples:Array[Dictionary]=[]
var driver_local_head:=Vector3(.37,1.60,.30)
var lights := false
var steer := 0.0
var steer_ask := 0.0
var throttle_ask := 0.0
var clutch_pedal := 0.0
var handbrake := false
var focused := true
var held_keys: Dictionary = {}
var auto_start := false
var auto_start_phase := 'heat'
var auto_start_clock := 0.0
var focus_bay := false
var local_feedback := ''
var feedback_until := 0.0
var camera_attributes: CameraAttributesPractical
var tools_panel: Panel
var capture := false
var smoke := false
var test_session := false
var capture_done := false
var quitting := false
var hud: RichTextLabel
var notice: Label
var gauges: Label
var status: Label
var sound: Node3D

func _ready() -> void:
	get_tree().auto_accept_quit = false
	get_window().title = ProjectSettings.get_setting('application/config/name')
	for arg in OS.get_cmdline_user_args():
		if arg == '--capture': capture = true
		if arg == '--smoke': smoke = true
		if arg == '--test-session': test_session = true
	# Each window owns its simulation; another open instance cannot steal its controls.
	if OS.has_feature('web'):
		browser_simulation = JavaScriptBridge.get_interface('KeralamSimulation')
	else:
		port = 49152 + OS.get_process_id()%16384
		var node := '/opt/homebrew/bin/node'
		if not FileAccess.file_exists(node): node = 'node'
		var server_path := ProjectSettings.globalize_path('res://bridge/server.mjs')
		if not OS.has_feature('editor') and OS.has_feature('macos'):
			var resources := OS.get_executable_path().get_base_dir().path_join('../Resources')
			node = resources.path_join('runtime/node')
			server_path = resources.path_join('bridge/server.mjs')
		var save_file := simulation_save_path()
		if not OS.has_feature('editor'):
			save_file = OS.get_user_data_dir().path_join(save_file.get_file())
		if capture or smoke or test_session: save_file = ''
		child_pid = OS.create_process(node,[server_path,str(port),save_file,"village" if preload("res://scripts/water_depth.gd").active else "studio","--estate-pilot" if preload("res://scripts/terrain_chunks.gd").enabled else "",preload("res://scripts/terrain_chunks.gd").bank.path if preload("res://scripts/terrain_chunks.gd").bank else ""])
	scenery = Node3D.new()
	scenery.set_script(Scenery)
	if not test_session and preload("res://scripts/water_depth.gd").active:
		scenery.life.restore()
		scenery.life_restored=true
	add_child(scenery)
	scenery.panel_broken.connect(func(index:int):send_message({"type":"broken-panel","index":index}))
	scenery.gate_collisions_changed.connect(func():scenery_sent=false)
	jeep = Node3D.new()
	jeep.set_script(JeepVisual)
	add_child(jeep)
	jeep.visible = false
	jeep.position = Vector3.ZERO
	camera = Camera3D.new()
	camera.fov = 38
	camera.near = 0.07
	camera.far = 450
	add_child(camera)
	camera.current = true
	camera_attributes = CameraAttributesPractical.new()
	camera_attributes.dof_blur_far_enabled = true
	camera_attributes.dof_blur_far_distance = 15
	camera_attributes.dof_blur_far_transition = 18
	camera_attributes.dof_blur_amount = .16
	camera.attributes = camera_attributes
	camera.position = jeep.position+Vector3(5,2.6,5)
	camera.look_at(jeep.position+Vector3(0,0.85,0))
	build_hud()
	build_audio()
	if not OS.has_feature('web'):
		peer.connect_to_host('127.0.0.1',port)

func simulation_save_path() -> String:
	return ProjectSettings.globalize_path('res://jeep-progress.json')

func panel(at: Vector2, size: Vector2) -> Panel:
	var p := Panel.new()
	p.position = at
	p.size = size
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.035,0.05,0.045,0.88)
	style.border_color = Color(0.58,0.61,0.48,0.4)
	style.set_border_width_all(1)
	style.set_corner_radius_all(5)
	p.add_theme_stylebox_override('panel',style)
	return p

func label(text: String, at: Vector2, size: int, parent: Node) -> Label:
	var n := Label.new()
	n.text = text
	n.position = at
	n.add_theme_font_size_override('font_size',size)
	n.add_theme_color_override('font_color',Color('#f0e6ce'))
	n.add_theme_color_override('font_shadow_color',Color(0.035,0.05,0.025,.85))
	n.add_theme_constant_override('shadow_offset_x',1)
	n.add_theme_constant_override('shadow_offset_y',2)
	parent.add_child(n)
	return n

func button(words: String,at: Vector2,size: Vector2,parent: Node,callback: Callable) -> Button:
	var n := Button.new()
	n.text = words
	n.position = at
	n.size = size
	n.focus_mode = Control.FOCUS_NONE
	n.add_theme_font_size_override('font_size',14)
	var style := StyleBoxFlat.new()
	style.bg_color = Color('#283027')
	style.border_color = Color('#74775a')
	style.set_border_width_all(1)
	style.set_corner_radius_all(4)
	n.add_theme_stylebox_override('normal',style)
	var hover := style.duplicate() as StyleBoxFlat
	hover.bg_color = Color('#49553d')
	n.add_theme_stylebox_override('hover',hover)
	n.add_theme_stylebox_override('pressed',hover)
	n.add_theme_color_override('font_color',Color('#e5ddbf'))
	n.pressed.connect(callback)
	parent.add_child(n)
	return n

func build_hud() -> void:
	var canvas := CanvasLayer.new()
	add_child(canvas)
	var heading := label('Monsoon',Vector2(34,20),46,canvas)
	var serif := SystemFont.new()
	serif.font_names = PackedStringArray(['Georgia','Times New Roman'])
	heading.add_theme_font_override('font',serif)
	label('MALAYORAM, KERALA  /  ESTATE JEEP · 1980',Vector2(36,77),12,canvas)
	button('Diorama',Vector2(36,111),Vector2(92,30),canvas,func(): set_view('world'))
	button('Inspect',Vector2(134,111),Vector2(92,30),canvas,func(): set_view('inspect'))
	button('Driver',Vector2(232,111),Vector2(92,30),canvas,func(): set_view('driver'))
	button('Recover Jeep · Backspace',Vector2(36,151),Vector2(288,34),canvas,func(): body_action('recover'))
	gear_mode_selector=OptionButton.new()
	gear_mode_selector.position=Vector2(36,195)
	gear_mode_selector.size=Vector2(160,34)
	gear_mode_selector.add_item('Automatic')
	gear_mode_selector.add_item('Manual')
	gear_mode_selector.item_selected.connect(func(index:int):drive_mode='automatic' if index==0 else 'manual')
	canvas.add_child(gear_mode_selector)
	button('- Gear',Vector2(202,195),Vector2(58,34),canvas,func():shift_gear(-1))
	button('+ Gear',Vector2(266,195),Vector2(58,34),canvas,func():shift_gear(1))
	for i in range(3):
		var selected_range:String=['D','N','R'][i]
		button(['Drive','Neutral','Reverse'][i],Vector2(36+i*98,239),Vector2(92,30),canvas,func(): select_drive_range(selected_range))
	var touch_toggle:=CheckButton.new()
	touch_toggle.text='Touch driving controls'
	touch_toggle.position=Vector2(36,282)
	touch_toggle.size=Vector2(288,34)
	canvas.add_child(touch_toggle)
	touch_controls=Control.new()
	touch_controls.size=Vector2(1440,900)
	touch_controls.mouse_filter=Control.MOUSE_FILTER_IGNORE
	canvas.add_child(touch_controls)
	for item in [['LEFT',KEY_A,Vector2(36,578)],['RIGHT',KEY_D,Vector2(136,578)],['BRAKE',KEY_S,Vector2(818,612)],['ACCELERATE',KEY_W,Vector2(930,612)]]:
		var code:Key=item[1]
		var pedal:=button(item[0],item[2],Vector2(92,84),touch_controls,func():pass)
		pedal.button_down.connect(func():held_keys[code]=true;focused=true)
		pedal.button_up.connect(func():held_keys.erase(code))
	touch_toggle.toggled.connect(func(enabled:bool):
		touch_controls.visible=enabled
		if not enabled:
			for code in [KEY_W,KEY_S,KEY_A,KEY_D]:held_keys.erase(code))
	touch_controls.visible=OS.has_feature('mobile')
	touch_toggle.button_pressed=touch_controls.visible
	parking_button=button('Parking brake',Vector2(36,326),Vector2(288,34),canvas,func():handbrake=not handbrake)
	var card := panel(Vector2(1080,32),Vector2(328,195))
	canvas.add_child(card)
	hud = RichTextLabel.new()
	hud.position = Vector2(18,14)
	hud.size = Vector2(300,125)
	hud.bbcode_enabled = true
	hud.add_theme_font_size_override('normal_font_size',15)
	card.add_child(hud)
	button('Start engine',Vector2(16,145),Vector2(144,34),card,begin_start)
	button('Stop engine',Vector2(168,145),Vector2(144,34),card,func(): key_on = false; auto_start = false)
	tools_panel = panel(Vector2(1080,242),Vector2(328,465))
	canvas.add_child(tools_panel)
	label('SERVICE & BODY',Vector2(16,12),13,tools_panel)
	var actions := [['Bonnet · F','bonnet'],['Tailgate · G','tailgate'],['Left door · F1','door-left'],['Driver door · F3','door-right'],['Padutha · U','curtains'],['Rear padutha','rear-curtain'],['Roof setup · M','top'],['Battery cable','battery'],['Windscreen · F2','windscreen'],['4×4 lever · J','transfer'],['Front hubs · Y','hubs'],['Rain · T','weather'],['Headlights · L','lights'],['Wipers · B','wiper'],['Inspect engine bay','engine-view'],['Fit/remove doors','doors-fit'],['Fuel cap · O','fuel-cap'],['Workshop refill','refill'],['Body paint','paint'],['Audio · F8','audio'],['Recover · ⌫','recover'],['Left cowl vent','vent-left'],['Right cowl vent','vent-right']]
	for i in range(actions.size()):
		var action: String = actions[i][1]
		button(actions[i][0],Vector2(16+(i%2)*152,42+(i/2)*32),Vector2(144,27),tools_panel,func(): body_action(action))
	label('Tab hides this panel',Vector2(16,438),12,tools_panel)
	var dash := panel(Vector2(32,776),Vector2(1376,87))
	canvas.add_child(dash)
	gauges = label('',Vector2(22,12),25,dash)
	label('W/S drive & brake   A/D steer   E/Q gears   Space parking brake   V camera   Drag orbit / scroll zoom',Vector2(22,53),13,dash)
	notice = label('',Vector2(36,716),18,canvas)
	notice.size = Vector2(990,54)
	notice.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	status = label('',Vector2(36,678),13,canvas)

func set_view(view: String) -> void:
	focus_bay = false
	if view=='driver': cam_mode = 2
	else:
		cam_mode = 0
		distance = 10.5 if view=='world' else 4.9
		pitch = .40 if view=='world' else .25
		yaw = .85
	camera_attributes.dof_blur_far_enabled = view=='world'

func body_action(action: String) -> void:
	if action=='recover':
		recovery_pending=true
		recovery_baseline=int(state.get('recoveries',0))
		recovery_retry=0
		local_feedback='Recovering to the workshop…'
		feedback_until=elapsed+2
		key_on=false
		auto_start=false
		gear='N'
		drive_range='D'
		automatic_gears.cooldown=0
		handbrake=true
		held_keys.clear()
		throttle_ask=0
		steer_ask=0
		send_message({'type':'action','action':'recover'})
		return
	if action=='audio':
		sound.muted=not sound.muted
		return
	if action=='lights': lights = not lights
	elif action=='engine-view':
		set_view('inspect')
		focus_bay = true
		distance = 3.5
		pitch = .6
		if not state.is_empty() and not state.bonnet: send_message({'type':'action','action':'bonnet'})
	else: send_message({'type':'action','action':action})

func begin_start() -> void:
	if state.is_empty(): return
	if state.jeep.engine=='seized':
		local_feedback='Engine seized after damage. Press F9 to recover and repair at the workshop.'
		feedback_until=elapsed+6
		return
	if absf(float(state.jeep.speed))>.2:
		local_feedback = 'Stop before using the assisted starting sequence.'
		feedback_until = elapsed+4
		return
	auto_start = true
	auto_start_clock = 0
	auto_start_phase = 'crank' if float(state.jeep.coolant)>=55 else 'heat'
	key_on = true
	gear = 'N'

func build_audio() -> void:
	sound = preload('res://scripts/jeep_audio.gd').new()
	sound.name = 'JeepAudio'
	add_child(sound)

func send_message(message: Dictionary) -> void:
	if browser_simulation:
		browser_simulation.send(JSON.stringify(message))
	elif connected:
		peer.put_data((JSON.stringify(message)+'\n').to_utf8_buffer())

func _process(dt: float) -> void:
	elapsed += dt
	if OS.has_feature('web'):
		connected = browser_simulation != null
	else:
		peer.poll()
		connected = peer.get_status() == StreamPeerTCP.STATUS_CONNECTED
	if not connected:
		scenery_sent=false
		retry_clock += dt
		if retry_clock>1.0 and not OS.has_feature('web'):
			retry_clock = 0
			peer.disconnect_from_host()
			pending = ''
			snapshots.clear()
			peer.connect_to_host('127.0.0.1',port)
	else:
		if not scenery_sent:
			send_message({'type':'scenery','obstacles':scenery.collision_obstacles})
			scenery_sent=true
		if browser_simulation:
			var frame = JSON.parse_string(browser_simulation.tick(dt))
			if frame is Dictionary:
				state = frame
				buffer_pose(frame)
				received_at = elapsed
		elif peer.get_available_bytes()>0:
			var packet := peer.get_data(peer.get_available_bytes())
			if packet[0]==OK:
				for parsed in snapshots.feed(packet[1]):
					state = parsed
					buffer_pose(parsed)
					received_at = elapsed
					if state.controls.key == 'off' and elapsed<2:
						gear = state.jeep.gear
				if snapshots.rejected:peer.disconnect_from_host();snapshots.clear()
		send_clock += dt
		if send_clock>=1.0/30.0:
			var input_dt := send_clock
			send_clock = 0
			send_controls(input_dt)
	if recovery_pending:
		if int(state.get('recoveries',0))>recovery_baseline:
			recovery_pending=false
			local_feedback='Recovered and repaired. Start engine, then release the parking brake.'
			feedback_until=elapsed+6
		else:
			recovery_retry+=dt
			if connected and recovery_retry>1:
				recovery_retry=0
				send_message({'type':'action','action':'recover'})
	if not state.is_empty():
		jeep.visible = true
		presentation_state=interpolated_pose()
		jeep.apply_state(presentation_state,dt,scenery)
		scenery.set_wet(state.wet)
		scenery.rain.global_position=jeep.position+Vector3(0,15,0)
		update_hud()
	update_camera(dt)
	update_sound(dt)
	if state.is_empty():
		status.text = 'Connecting to the local Jeep simulation…'
	elif not connected or elapsed-received_at>0.75:
		status.text = 'SIMULATION DISCONNECTED — controls released; reconnecting'
	if capture and elapsed>5 and not capture_done and not state.is_empty():
		capture_done = true
		capture_frame()
	if smoke and elapsed>24 and not quitting:
		print('GODOT_SMOKE_STATE '+JSON.stringify(state))
		finish()
	if elapsed>20 and state.is_empty():
		push_error('No simulation connection after 20 seconds.')
		get_tree().quit(1)

func send_controls(dt: float) -> void:
	var active := focused and not capture
	if drive_mode=='automatic' and not auto_start and not state.is_empty():
		var wheelspin:=false
		var driven:Array=['RL','RR'] if state.jeep.transfer=='2H' or state.jeep.hubs!='locked' else ['FL','FR','RL','RR']
		for wheel in driven:
			var tread_speed:=absf(float(state.jeep.wheels[wheel].spin))*float(state.geometry.wheelRadius)
			if tread_speed>absf(float(state.jeep.speed))*1.4+1.8:wheelspin=true
		gear=automatic_gears.select(dt,gear,float(state.rpm),float(state.jeep.speed),throttle_ask,String(state.jeep.engine),drive_range,wheelspin)
	var key := 'on' if key_on else 'off'
	# The reference stage turns the key on when either heat or start is held.
	if active:
		if is_held(KEY_C):
			key_on = true
			key = 'heat'
		if is_held(KEY_K):
			key_on = true
			key = 'start'
	var throttle_target := 1.0 if active and (is_held(KEY_W) or is_held(KEY_UP)) else 0.0
	# DEFAULT_DRIVE from the reference controller: eased throttle, steering and clutch release.
	throttle_ask = move_toward(throttle_ask,throttle_target,((1.2 if drive_mode=='automatic' else 2.0) if throttle_target>throttle_ask else 4.0)*dt)
	var throttle := throttle_ask
	if drive_mode=='automatic':throttle*=.12+.88*(1-clampf(automatic_gears.torque_cut/.35,0,1))
	var brake := 1.0 if not focused or (active and (is_held(KEY_S) or is_held(KEY_DOWN))) else 0.0
	clutch_pedal = 1.0 if active and is_held(KEY_SHIFT) else maxf(0.0,clutch_pedal-dt/0.4)
	var manual := clutch_pedal>0.0
	var target := 0.0
	if active:
		target = float(is_held(KEY_A) or is_held(KEY_LEFT))-float(is_held(KEY_D) or is_held(KEY_RIGHT))
	var speed := absf(float(state.get('jeep',{}).get('speed',0)))
	var lock := float(state.get('look',{}).get('steerLimit',0.4))
	var outward := absf(target)>absf(steer_ask) and (steer_ask==0 or signf(steer_ask)==signf(target))
	steer_ask = move_toward(steer_ask,target,(2.5 if outward else 4.0)*dt)
	steer = move_toward(steer,steer_ask*lock,0.9*dt)
	if auto_start:
		auto_start_clock += dt
		if not state.get('batteryConnected',true) or float(state.jeep.fuel)<=0 or auto_start_clock>20:
			auto_start = false
			local_feedback = 'Starting stopped: check the battery connection and diesel.'
			feedback_until = elapsed+6
		elif state.jeep.engine=='running':
			auto_start = false
			gear = '1'
			drive_range='D'
		else:
			if auto_start_phase=='heat' and float(state.jeep.glow)>=.78: auto_start_phase = 'crank'
			key = 'heat' if auto_start_phase=='heat' else 'start'
			throttle = 0
			brake = 1
	if smoke:
		key = 'heat' if elapsed<9 else 'start' if elapsed<12 else 'on'
		gear = '1' if elapsed>13 else 'N'
		throttle = 0.6 if elapsed>13 and elapsed<20 else 0.0
		brake = 1.0 if elapsed>20 else 0.0
	send_message({'type':'input','controls':{'key':key,'gear':gear,'throttle':throttle,'brake':brake,'steer':steer,'clutch':clutch_pedal,'manualClutch':manual,'stop':active and is_held(KEY_X),'handbrake':handbrake,'lights':lights}})

func update_hud() -> void:
	var j: Dictionary = state.jeep
	var battery := bool(state.get('batteryConnected',true))
	parking_button.text='Release parking brake' if state.controls.handbrake else 'Apply parking brake'
	hud.text = '[color=#d7c48e]1980 · ESTATE UTILITY[/color]\n[b]%s[/b]   /   KEY %s\nGlow %02.0f%%  ·  %s  ·  hubs %s\nBattery %s  ·  %.0f%% charge'%[String(j.engine).to_upper(),String(state.controls.key).to_upper(),float(j.glow)*100,j.transfer,j.hubs,'connected' if battery else 'DISCONNECTED',float(j.charge)/55*100]
	gauges.text = '%02.0f km/h     %s %s     %04.0f rpm     %.1f L diesel     %.0f °C'%[absf(j.speed)*3.6,'AUTO '+drive_range if drive_mode=='automatic' else 'MANUAL',gear,float(state.rpm),float(j.fuel),float(j.coolant)]
	notice.text = local_feedback if elapsed<feedback_until else state.notice
	if not String(state.saveError).is_empty(): notice.text = state.saveError
	status.text = ('Parking brake applied  ·  Space releases it' if state.controls.handbrake else 'Parking brake released')+'   /   '+('Monsoon shower' if state.wet else 'Late afternoon')
	if float(j.damage)>0:status.text+='   /   Damage %d%% · Backspace recovers'%roundi(float(j.damage)*100)
	elif j.engine=='running' and float(state.rpm)>3900 and gear!='4':status.text+='   /   High revs in gear '+gear+' · E shifts up'
	if not focused: status.text += '   /   Click the game window for keyboard control'

func update_camera(dt: float) -> void:
	camera.fov = 70.0 if cam_mode==2 else 38.0
	var target := jeep.position+Vector3(0,1.0,0)
	var front := -jeep.basis.z
	if focus_bay: target += front*.72
	var desired: Vector3
	if cam_mode==0:
		desired = target+Vector3(cos(yaw)*cos(pitch),sin(pitch),sin(yaw)*cos(pitch))*distance
	elif cam_mode==1:
		desired = target-front*7+Vector3(0,2.6,0)
		target += front*2
	else:
		var body: Node3D = jeep.nodes.body
		desired = body.to_global(Vector3(0.37,1.60,0.30))
		target = desired-body.global_basis.z*15-body.global_basis.y*1.6
	if cam_mode==2:
		var snap:=camera.position.distance_to(desired)>2
		var local_head:=jeep.to_local(desired)
		driver_local_head=local_head if snap else driver_local_head.lerp(local_head,1-exp(-dt*25))
		camera.position=jeep.to_global(driver_local_head)
		var up:=Vector3.UP.lerp(jeep.nodes.body.global_basis.y,.2).normalized()
		var aim:=Transform3D(Basis.IDENTITY,camera.position).looking_at(target,up)
		camera.quaternion=aim.basis.get_rotation_quaternion() if snap else camera.quaternion.slerp(aim.basis.get_rotation_quaternion(),1-exp(-dt*14))
	else:
		camera.position=camera.position.lerp(desired,1.0-exp(-dt*8))
		camera.look_at(target,Vector3.UP)

func update_sound(dt: float) -> void:
	if sound and not state.is_empty():
		sound.update(state,dt,jeep.nodes.engine_assembly.global_position)
	if jeep.has_node('MirrorReflections'):
		jeep.get_node('MirrorReflections').update(camera,dt)

func is_held(code: Key) -> bool:
	return held_keys.get(code,false)

func _input(event: InputEvent) -> void:
	if event is InputEventKey:
		var code: Key = event.physical_keycode if event.physical_keycode != 0 else event.keycode
		if event.pressed: focused = true
		if event.pressed: held_keys[code] = true
		else: held_keys.erase(code)
		if event.ctrl_pressed or event.meta_pressed or event.alt_pressed:
			return
	if event is InputEventMouseMotion and get_viewport().gui_get_hovered_control()!=null:return
	if event is InputEventMouseMotion and (Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT) or Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT)):
		yaw -= event.relative.x*0.006
		pitch = clampf(pitch+event.relative.y*0.004,0.05,1.2)
	if event is InputEventMouseButton and event.pressed:
		if event.button_index==MOUSE_BUTTON_WHEEL_UP: distance = maxf(2.3,distance-0.5)
		if event.button_index==MOUSE_BUTTON_WHEEL_DOWN: distance = minf(20,distance+0.5)
	if not event is InputEventKey or not event.pressed or event.echo: return
	var code: Key = event.physical_keycode if event.physical_keycode != 0 else event.keycode
	match code:
		KEY_I: key_on = not key_on
		KEY_E: shift_gear(1)
		KEY_Q: shift_gear(-1)
		KEY_F9, KEY_BACKSPACE: body_action('recover')
		KEY_F8: sound.muted=not sound.muted
		KEY_B: send_message({'type':'action','action':'wiper'})
		KEY_COMMA: send_message({'type':'action','action':'indicator-left'})
		KEY_PERIOD: send_message({'type':'action','action':'indicator-right'})
		KEY_M: send_message({'type':'action','action':'top'})
		KEY_U: send_message({'type':'action','action':'curtains'})
		KEY_F2: send_message({'type':'action','action':'windscreen'})
		KEY_SPACE: handbrake = not handbrake
		KEY_1: select_drive_range('D')
		KEY_2: gear = '2'
		KEY_3: gear = '3'
		KEY_4: gear = '4'
		KEY_N: select_drive_range('N')
		KEY_R: select_drive_range('R')
		KEY_L: lights = not lights
		KEY_V: cam_mode = (cam_mode+1)%3
		KEY_TAB: tools_panel.visible = not tools_panel.visible
		KEY_F1: send_message({'type':'action','action':'door-left'})
		KEY_F3: send_message({'type':'action','action':'door-right'})
		KEY_F: send_message({'type':'action','action':'bonnet'})
		KEY_G: send_message({'type':'action','action':'tailgate'})
		KEY_J: send_message({'type':'action','action':'transfer'})
		KEY_Y: send_message({'type':'action','action':'hubs'})
		KEY_T: send_message({'type':'action','action':'weather'})
		KEY_P: send_message({'type':'action','action':'job'})
		KEY_O: send_message({'type':'action','action':'fuel-cap'})
		KEY_ESCAPE: finish()

func _notification(what: int) -> void:
	if what==NOTIFICATION_WM_CLOSE_REQUEST: finish()
	if what==NOTIFICATION_APPLICATION_FOCUS_OUT or what==NOTIFICATION_WM_WINDOW_FOCUS_OUT:
		focused = false
		held_keys.clear()
		steer_ask = 0
		throttle_ask = 0
		clutch_pedal = 0
		steer = 0
		if connected: send_message({'type':'input','controls':{'throttle':0,'brake':1,'clutch':1}})
	if what==NOTIFICATION_APPLICATION_FOCUS_IN or what==NOTIFICATION_WM_WINDOW_FOCUS_IN: focused = true

func capture_frame() -> void:
	await RenderingServer.frame_post_draw
	var output := ProjectSettings.globalize_path('res://preview.png')
	var result := get_viewport().get_texture().get_image().save_png(output)
	print('CAPTURE_RESULT ',result,' ',output)
	finish(0 if result==OK else 1)

func _exit_tree() -> void:
	if sound: sound.stop_all()
	peer.disconnect_from_host()
	if child_pid>0 and OS.is_process_running(child_pid): OS.kill(child_pid)

func finish(code: int = 0) -> void:
	if quitting: return
	quitting = true
	send_message({'type':'shutdown'})
	for i in range(20):
		if child_pid<=0 or not OS.is_process_running(child_pid): break
		await get_tree().create_timer(0.05).timeout
	get_tree().quit(code)

func shift_gear(direction: int) -> void:
	drive_mode='manual'
	if gear_mode_selector:gear_mode_selector.select(1)
	var gears := ['R','N','1','2','3','4']
	gear = gears[clampi(gears.find(gear)+direction,0,5)]

func select_drive_range(value:String) -> void:
	if not state.is_empty() and absf(float(state.jeep.speed))>.3 and value in ['D','R'] and (gear=='R')!=(value=='R'):
		local_feedback='Stop before changing direction.';feedback_until=elapsed+4;return
	drive_range=value
	if drive_mode=='manual':gear='1' if value=='D' else value

func buffer_pose(frame:Dictionary) -> void:
	if not pose_samples.is_empty():
		var previous:Dictionary=pose_samples[-1]
		if Vector2(frame.jeep.x,frame.jeep.z).distance_to(Vector2(previous.jeep.x,previous.jeep.z))>10 or float(frame.look.time)<float(previous.look.time):pose_samples.clear()
	pose_samples.append(frame)
	while pose_samples.size()>12:pose_samples.pop_front()

func interpolated_pose() -> Dictionary:
	if pose_samples.size()<2:return state
	var time:=float(pose_samples[-1].look.time)+minf(.04,elapsed-received_at)-.05
	var a:Dictionary=pose_samples[0]
	var b:Dictionary=pose_samples[-1]
	for sample in pose_samples:
		if float(sample.look.time)<=time:a=sample
		if float(sample.look.time)>=time:b=sample;break
	var span:=float(b.look.time)-float(a.look.time)
	var t:=clampf((time-float(a.look.time))/span,0,1) if span>.00001 else 1.0
	var result:Dictionary=state.duplicate(true)
	for key in ['x','z','roll','pitch','steered']:
		result.jeep[key]=lerpf(float(a.jeep[key]),float(b.jeep[key]),t)
	result.jeep.heading=lerp_angle(float(a.jeep.heading),float(b.jeep.heading),t)
	for key in ['base','heave']:result.look[key]=lerpf(float(a.look[key]),float(b.look[key]),t)
	for key in ['roll','pitch','heave']:result.look.rock[key]=lerpf(float(a.look.rock[key]),float(b.look.rock[key]),t)
	for wheel in ['FL','FR','RL','RR']:
		result.look.ground[wheel]=lerpf(float(a.look.ground[wheel]),float(b.look.ground[wheel]),t)
		result.jeep.wheels[wheel].turned=lerpf(float(a.jeep.wheels[wheel].turned),float(b.jeep.wheels[wheel].turned),t)
	return result
