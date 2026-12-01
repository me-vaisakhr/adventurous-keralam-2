extends Node3D
const TautCloth = preload('res://scripts/taut_cloth.gd')

var nodes: Dictionary = {}
var rests: Dictionary = {}
var headlights: Array[SpotLight3D] = []
var cargo: Node3D
var bonnet := 0.0
var gate := 0.0
var elapsed := 0.0
var light_materials: Dictionary = {}
var dial: Node2D
var gear_visual: Node3D
var cloth_materials: Array[ShaderMaterial] = []
var cloth_bindings: Array[Dictionary] = []
const RAIN_LAYER:=1<<18
var wet_film:=0.0
var glass_materials: Array[ShaderMaterial] = []
var fuel_cap_open := 0.0
var last_impact_id := 0
var impact_jolt := 0.0
var impact_strength := 0.0
var exhaust_start_boost := 0.0
var exhaust_load_boost := 0.0
var exhaust_previous_engine := 'stopped'
var exhaust_previous_throttle := 0.0
var exhaust: GPUParticles3D
var paint_materials: Array[StandardMaterial3D] = []
var positive_mesh: Mesh
var battery_was_connected := true
var door_angles := {'left':0.0,'right':0.0}
var wipe_times:=Image.create_empty(192,64,false,Image.FORMAT_RF)
var wipe_texture:ImageTexture
var blade_ends:Array=[]
var previous_blades:Array=[]
var glass_clock:=100.
var bead_travel:=0.
var wiper_phase := 0.0
var vent_angles := {'left':0.0,'right':0.0}

func _ready() -> void:
	var model := (load('res://assets/monsoon-jeep.glb') as PackedScene).instantiate() as Node3D
	add_child(model)
	for node in model.find_children('*', 'Node3D', true, false):
		nodes[String(node.name)] = node
		rests[String(node.name)] = node.transform
		var title := String(node.name).to_lower()
		if '__' not in title and (title.begins_with('canvas') or title.begins_with('curtain') or title.begins_with('hood_frame') or title.begins_with('roof_front_header') or title.begins_with('roof_rack') or title.begins_with('screen_drops') or title.begins_with('roof_load')):
			node.visible = false
		if node is MeshInstance3D:
			var mesh := node as MeshInstance3D
			var span:float=(mesh.global_transform*mesh.get_aabb()).size.length()
			if span<.24:
				mesh.visibility_range_end=clampf(span*120.,6.,28.)
				mesh.visibility_range_end_margin=1.5
				if span<.12:mesh.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			# Preserve the authored material separation and improve real-time microdetail.
			for surface in range(mesh.mesh.get_surface_count()):
				var source := mesh.get_active_material(surface) as StandardMaterial3D
				if source:
					var name_lower := source.resource_name.to_lower()
					var m := source.duplicate() as StandardMaterial3D
					if ('glass' in name_lower or 'window' in name_lower) and 'headlamp' not in name_lower:
						m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
						m.albedo_color.a = .17 if 'glass' in name_lower else .23
						m.roughness = .12
						m.cull_mode = BaseMaterial3D.CULL_DISABLED
					if 'enamel' in name_lower:
						m.metallic = .12
						m.roughness = .29
						if 'olive' in name_lower: paint_materials.append(m)
						m.clearcoat_enabled = true
						m.clearcoat = .4
						m.clearcoat_roughness = .22
					if 'canvas' in name_lower or 'padutha' in name_lower:
						m.roughness = .98
						m.albedo_texture = load('res://assets/canvas-weave.png')
						m.uv1_scale = Vector3(3,3,3)
						m.cull_mode = BaseMaterial3D.CULL_DISABLED
					if 'binding' in name_lower:
						m.albedo_texture = null
						m.albedo_color = Color('#34392d')
					mesh.set_surface_override_material(surface,m)
					if 'padutha' in name_lower or 'cotton' in name_lower:
						var cloth := ShaderMaterial.new()
						cloth.shader = load('res://scripts/canvas.gdshader')
						cloth.set_shader_parameter('tint',Color('#5a5c52'))
						cloth.set_shader_parameter('woven',load('res://assets/canvas-weave.png'))
						cloth.set_shader_parameter('roof',String(node.name)=='canvas_roof')
						mesh.set_surface_override_material(surface,cloth)
						cloth_materials.append(cloth)
						cloth_bindings.append({'node':mesh,'material':cloth})
					if ('glass' in name_lower or 'window' in name_lower) and 'headlamp' not in name_lower:
						var clear := ShaderMaterial.new()
						clear.shader = load('res://scripts/rain_glass.gdshader')
						clear.set_shader_parameter('tint',Color(.68,.79,.71,.12))
						var pane:=mesh.get_aabb()
						clear.set_shader_parameter('pane_min',pane.position)
						clear.set_shader_parameter('pane_size',pane.size)
						clear.set_shader_parameter('windscreen','windscreen' in String(node.name).to_lower())
						mesh.set_surface_override_material(surface,clear)
						glass_materials.append(clear)
				if source and 'nickel' in source.resource_name.to_lower():
					var m := source.duplicate() as StandardMaterial3D
					m.metallic = 0.85
					mesh.set_surface_override_material(surface,m)
	for required in ['body','front_axle','rear_axle','steer_left','steer_right','steering_wheel','front_left_wheel','front_right_wheel','rear_left_wheel','rear_right_wheel','gear_lever','transfer_lever']:
		assert(nodes.has(required),'Required articulated Jeep pivot missing: '+required+'. Disable Godot name suffix processing on the GLB import.')
	for part in nodes:
		var node: Node3D = nodes[part]
		if node is MeshInstance3D and ('headlamp_lens' in part or 'parking_front_' in part or 'tail_lamp' in part or 'indicator_' in part or 'glow' in part or 'Headlamp' in part or 'Tail_lamp' in part):
			var source := node.get_active_material(0) as StandardMaterial3D
			if source:
				var m := source.duplicate() as StandardMaterial3D
				m.emission_enabled = true
				node.set_surface_override_material(0,m)
				light_materials[part] = m
	cargo = Node3D.new()
	nodes.body.add_child(cargo)
	gear_visual = Node3D.new()
	gear_visual.set_script(load('res://scripts/running_gear.gd'))
	add_child(gear_visual)
	gear_visual.setup(self)
	var damage_view := preload('res://scripts/vehicle_damage.gd').new()
	damage_view.name='VehicleDamage'
	add_child(damage_view)
	damage_view.setup(self)
	var collision_effects:=preload('res://scripts/collision_effects.gd').new()
	collision_effects.name='CollisionEffects'
	add_child(collision_effects)
	collision_effects.setup(self,get_parent().scenery)
	for panel in ['canvas_roof','door_left','door_right','windscreen','curtain_rear','curtain_left','curtain_right']:
		if nodes.has(panel):add_rain_blocker(nodes[panel])
	setup_wipe_map()
	setup_cloth()
	make_exhaust()
	for side in ['left','right']:
		var mount: Node3D = nodes['side_mirror_'+side]
		var rest: Transform3D = rests['side_mirror_'+side]
		rest.basis = rest.basis*Basis(Vector3.UP,.20 if side=='left' else -.20)
		mount.transform = rest
		rests['side_mirror_'+side] = rest
	var mirrors := preload('res://scripts/mirror_reflections.gd').new()
	mirrors.name = 'MirrorReflections'
	add_child(mirrors)
	mirrors.setup(self)
	if nodes.has('speedometer_dial'):
		var viewport := SubViewport.new()
		viewport.size = Vector2i(256,256)
		viewport.transparent_bg = true
		viewport.disable_3d = true
		viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
		add_child(viewport)
		dial = Node2D.new()
		dial.set_script(load('res://scripts/speedometer.gd'))
		viewport.add_child(dial)
		var face := MeshInstance3D.new()
		var quad := QuadMesh.new()
		quad.size = Vector2(0.124,0.124)
		face.mesh = quad
		var m := StandardMaterial3D.new()
		m.albedo_texture = viewport.get_texture()
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
		m.roughness = 0.65
		face.material_override = m
		nodes.speedometer_dial.add_child(face)
		face.position.z = 0.012
	for side in ['left','right']:
		var light := SpotLight3D.new()
		var lens: MeshInstance3D = nodes['headlamp_lens_'+side]
		light.position = nodes.body.to_local(lens.to_global(lens.get_aabb().get_center()))+Vector3(0,0,-.025)
		light.light_color = Color('#ffe2a0')
		light.light_energy = 3.0
		light.spot_range = 35
		light.spot_angle = 32
		light.shadow_enabled = true
		nodes['body'].add_child(light)
		headlights.append(light)

func panel_uv(p: Vector3,bounds: AABB,role: int) -> Vector2:
	var q := (p-bounds.position)/bounds.size.max(Vector3(.0001,.0001,.0001))
	return Vector2(q.x,q.z) if role==1 else Vector2(q.x,q.y) if role==4 else Vector2(q.z,q.y)

func setup_cloth() -> void:
	for binding in cloth_bindings:
		var mesh: MeshInstance3D = binding.node
		var at: Node = mesh
		var role := 0
		while at!=self and at!=null:
			match String(at.name):
				'canvas_roof': role = 1
				'curtain_left': role = 2
				'curtain_right': role = 3
				'curtain_rear': role = 4
			at = at.get_parent()
		if role==0: continue
		var bounds := mesh.mesh.get_aabb()
		var window := Rect2()
		for sibling in mesh.get_parent().get_children():
			if not sibling is MeshInstance3D or sibling==mesh: continue
			var has_window := false
			for surface in range(sibling.mesh.get_surface_count()):
				var material: Material = sibling.mesh.surface_get_material(surface)
				if material and 'window' in material.resource_name.to_lower(): has_window = true
			if not has_window: continue
			var b: AABB = sibling.mesh.get_aabb()
			var low := Vector2(INF,INF)
			var high := Vector2(-INF,-INF)
			for corner in range(8):
				var p := b.position+Vector3(b.size.x if corner&1 else 0,b.size.y if corner&2 else 0,b.size.z if corner&4 else 0)
				var uv := panel_uv(mesh.to_local(sibling.to_global(p)),bounds,role)
				low = low.min(uv)
				high = high.max(uv)
			window = Rect2(low,high-low)
		var rows := []
		if role==1 and nodes.has('cloth_bow_middle'):
			var support := panel_uv(mesh.to_local(nodes.cloth_bow_middle.global_position),bounds,role)
			rows.append(clampi(roundi(support.y*12),1,11))
		var size := Vector2(bounds.size.x,bounds.size.z) if role==1 else Vector2(bounds.size.x,bounds.size.y) if role==4 else Vector2(bounds.size.z,bounds.size.y)
		binding.field = TautCloth.new(size,window,rows)
		binding.role = role
		binding.material.set_shader_parameter('cloth_role',role)
		binding.material.set_shader_parameter('cloth_min',bounds.position)
		binding.material.set_shader_parameter('cloth_extent',bounds.size)
		binding.material.set_shader_parameter('cloth_window',Vector4(window.position.x,window.position.y,window.end.x,window.end.y))
		binding.material.set_shader_parameter('cloth_offsets',binding.field.offsets)

func update_cloth(dt: float,state: Dictionary) -> void:
	var i := 0
	for binding in cloth_bindings:
		if not binding.has('field') or not binding.node.is_visible_in_tree(): continue
		var wind: float = (.16+(.12 if state.wet else 0)+minf(absf(float(state.jeep.speed))*.012,.3))*sin(elapsed*.8+i*1.7)
		binding.field.advance(dt,wind)
		binding.material.set_shader_parameter('cloth_offsets',binding.field.offsets)
		i += 1

func make_exhaust() -> void:
	if not nodes.has('exhaust_tip'): return
	exhaust = GPUParticles3D.new()
	exhaust.amount = 64
	exhaust.local_coords = false
	exhaust.fixed_fps = 60
	exhaust.lifetime = 1.6
	exhaust.emitting = false
	exhaust.visibility_aabb = AABB(Vector3(-1,-.3,-1),Vector3(3,2,2))
	var process := ParticleProcessMaterial.new()
	process.direction = Vector3.RIGHT
	process.spread = 9
	process.initial_velocity_min = .25
	process.initial_velocity_max = .5
	process.gravity = Vector3(0,.11,0)
	process.scale_min = .11
	process.scale_max = .19
	var growth := Curve.new()
	growth.add_point(Vector2(0,.13))
	growth.add_point(Vector2(.3,.5))
	growth.add_point(Vector2(1,1))
	var growth_texture := CurveTexture.new()
	growth_texture.curve = growth
	process.scale_curve = growth_texture
	process.color = Color(.3,.32,.3,.16)
	exhaust.process_material = process
	var mesh := QuadMesh.new()
	mesh.size = Vector2.ONE
	var smoke := StandardMaterial3D.new()
	smoke.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	smoke.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	smoke.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	smoke.vertex_color_use_as_albedo = true
	smoke.albedo_color = Color(1,1,1,1)
	# A wispy, irregular puff rather than a uniformly shaded circular sprite.
	var noise := FastNoiseLite.new()
	noise.seed = 1980
	noise.frequency = .095
	var image := Image.create(96,96,false,Image.FORMAT_RGBA8)
	for y in range(96):
		for x in range(96):
			var r := Vector2((x-47.5)/47.5,(y-47.5)/47.5).length()
			var wisps := .5+.5*noise.get_noise_2d(x,y)
			image.set_pixel(x,y,Color(1,1,1,pow(maxf(0,1-r*r),2.2)*wisps))
	smoke.albedo_texture = ImageTexture.create_from_image(image)
	var fade := Gradient.new()
	fade.set_color(0,Color(1,1,1,0))
	fade.add_point(.08,Color(1,1,1,.8))
	fade.add_point(.25,Color.WHITE)
	fade.set_color(fade.get_point_count()-1,Color(1,1,1,0))
	var lifetime_fade := GradientTexture1D.new()
	lifetime_fade.gradient = fade
	process.color_ramp = lifetime_fade
	mesh.material = smoke
	exhaust.draw_pass_1 = mesh
	nodes.exhaust_tip.add_child(exhaust)

func pose(part: String, axis: Vector3, angle: float) -> void:
	if not nodes.has(part):
		return
	var rest: Transform3D = rests[part]
	nodes[part].transform = Transform3D(rest.basis * Basis(axis,angle),rest.origin)

func add_rain_blocker(panel:Node3D)->void:
	var meshes:=panel.find_children("*","MeshInstance3D",true,false)
	if panel is MeshInstance3D:meshes.append(panel)
	var bounds:=AABB()
	for item in meshes:
		var part:=item as MeshInstance3D
		if not part.mesh:continue
		var local_bounds:AABB=(panel.global_transform.affine_inverse()*part.global_transform)*part.get_aabb()
		bounds=local_bounds if not bounds.has_volume() else bounds.merge(local_bounds)
	if bounds.size.length()<.1:return
	var blocker:=GPUParticlesCollisionBox3D.new()
	blocker.cull_mask=RAIN_LAYER
	blocker.size=bounds.size.max(Vector3.ONE*.04)
	panel.add_child(blocker)
	blocker.position=bounds.get_center()

func wheel_surface(at:Vector3,scenery:Node3D)->float:
	return scenery.height_at(at.x,at.z)+preload("res://scripts/water_depth.gd").bund(at.x,at.z)

func apply_state(state: Dictionary, dt: float, scenery: Node3D) -> void:
	var j: Dictionary = state.jeep
	position = Vector3(j.x,0,j.z)
	rotation.y = float(j.heading) - PI/2.0
	var body_rest: Transform3D = rests['body']
	# The stage's actual engine shake, not a synthetic sine unrelated to cranking/revs.
	var look: Dictionary = state.look
	elapsed = float(look.time)
	var impact: Dictionary = state.get('impact',{})
	if int(impact.get('id',0))>last_impact_id:
		last_impact_id=int(impact.id)
		impact_jolt=.45
		impact_strength=clampf(float(impact.get('speed',0))/10.0,0,1)
	impact_jolt=maxf(0,impact_jolt-dt)
	var contact_shudder := sin((.45-impact_jolt)*42.0)*pow(impact_jolt/.45,2)*impact_strength
	var rock: Dictionary = look.rock
	var roll := float(j.roll)+float(rock.roll)
	var pitch := float(j.pitch)+float(rock.pitch)+contact_shudder*.025
	var rolling := Basis(Vector3.BACK,roll)
	var pitching := Basis(Vector3.RIGHT,pitch)
	var roll_centre := Vector3(0,0.4,-0.16)
	var pitch_centre := Vector3(0,0.75,-0.16)
	var body_at := rolling*(body_rest.origin-roll_centre)+roll_centre
	body_at = pitching*(body_at-pitch_centre)+pitch_centre
	body_at.y += float(look.heave)+float(rock.heave)
	position.y = float(look.get('base',0))
	nodes['body'].transform = Transform3D(pitching*rolling*body_rest.basis,body_at)
	var controls: Dictionary = state.controls
	var steer := float(j.steered)
	var wheelbase := float(state.geometry.wheelbase)
	var half_track := float(state.geometry.track)*.5
	var inner := atan(tan(absf(steer))/(1.0-half_track*tan(absf(steer))/wheelbase))
	var outer := atan(tan(absf(steer))/(1.0+half_track*tan(absf(steer))/wheelbase))
	pose('steer_left',Vector3.UP,signf(steer)*(inner if steer>0 else outer))
	pose('steer_right',Vector3.UP,signf(steer)*(outer if steer>0 else inner))
	var wheel_names := {'FL':'front_left_wheel','FR':'front_right_wheel','RL':'rear_left_wheel','RR':'rear_right_wheel'}
	var heights: Dictionary = look.ground
	for wheel in wheel_names:
		pose(wheel_names[wheel],Vector3.RIGHT,-float(j.wheels[wheel].turned))
		if j.broken.has('wheel-'+wheel):nodes[wheel_names[wheel]].basis=Basis(Vector3.FORWARD,.12 if wheel in ['FL','RL'] else -.12)*nodes[wheel_names[wheel]].basis
	for axle in ['front','rear']:
		var left := 'FL' if axle=='front' else 'RL'
		var right_wheel := 'FR' if axle=='front' else 'RR'
		var rest: Transform3D = rests[axle+'_axle']
		var left_height:float=heights[left]
		var right_height:float=heights[right_wheel]
		var hub:=rest.origin+Vector3.UP*(left_height+right_height)*.5
		var rearward:Vector3=nodes.body.transform.basis.z.normalized()
		# Keep the axle in its wheel arch as the chassis pitches. Suspension
		# travel still comes from the simulated wheel loads and droop.
		if absf(rearward.y)>.001 and rearward.z>.5:
			var station:float=(rest.origin-body_rest.origin).dot(body_rest.basis.z.normalized())
			var shift:float=(station-(hub-body_at).dot(rearward))/rearward.z
			var forward_shift:Vector3=global_basis.z*shift
			var left_at:=to_global(rest.origin+Vector3.LEFT*half_track)
			var right_at:=to_global(rest.origin+Vector3.RIGHT*half_track)
			var left_rise:=wheel_surface(left_at+forward_shift,scenery)-wheel_surface(left_at,scenery)
			var right_rise:=wheel_surface(right_at+forward_shift,scenery)-wheel_surface(right_at,scenery)
			var denominator:=shift*rearward.z+(left_rise+right_rise)*.5*rearward.y
			var ratio:=clampf(shift*rearward.z/denominator,.5,1.5) if absf(denominator)>.0001 else 1.
			hub.z=rest.origin.z+shift*ratio
			left_height+=left_rise*ratio
			right_height+=right_rise*ratio
			hub.y=rest.origin.y+(left_height+right_height)*.5
		var axle_roll:=atan2(right_height-left_height,half_track*2.)
		nodes[axle+'_axle'].transform=Transform3D(rest.basis*Basis(Vector3.BACK,axle_roll),hub)
	pose('steering_wheel',Vector3.UP,steer*16)
	var gear_swing := {'R':-0.3,'N':0.0,'1':0.25,'2':-0.25,'3':0.25,'4':-0.25}
	var transfer_swing := {'2H':0.3,'4H':0.1,'N':-0.1,'4L':-0.3}
	pose('gear_lever',Vector3.RIGHT,gear_swing[controls.gear])
	pose('transfer_lever',Vector3.RIGHT,transfer_swing[j.transfer])
	pose('handbrake',Vector3.RIGHT,0.5 if controls.handbrake else 0.0)
	pose('hub_left',Vector3.RIGHT,PI/2 if j.hubs=='locked' else 0.0)
	pose('hub_right',Vector3.RIGHT,PI/2 if j.hubs=='locked' else 0.0)
	var key_turn := {'off':0.0,'on':0.55,'heat':1.0,'start':1.45}
	pose('ignition_key',Vector3.BACK,key_turn[controls.key])
	pose('windscreen',Vector3.RIGHT,-1.70 if j.windscreen=='folded' else 0.0)
	glass_clock+=dt
	if bool(state.get('batteryConnected',true)) and float(j.charge)>1:
		var before:=wiper_phase
		update_wipers(dt,bool(state.get('wiper',false)))
		if before!=wiper_phase:update_wipe_map()
	pose('fan',Vector3.BACK,-elapsed*float(state.rpm)*0.09 if j.engine!='stopped' else 0.0)
	if nodes.has('stop_knob'):
		var stop_rest: Transform3D = rests.stop_knob
		nodes.stop_knob.transform = Transform3D(stop_rest.basis,stop_rest.origin+stop_rest.basis.z*(0.05 if controls.stop else 0.0))
	var bob := float(look.tremble.bob)
	var phase := float(look.tremble.phase)
	for side in ['left','right']:
		pose('side_mirror_'+side,Vector3.RIGHT,clampf(absf(bob)*.45,0.0,.0015)*sin(phase+(0.7 if side=='left' else 2.4)))
	# The new hood bows are bolted into sockets; only the canvas flexes.
	pose('curtain_rear',Vector3.RIGHT,0.0)
	update_cloth(dt,state)
	var rainfall:float=scenery.rain_intensity if scenery.rain_intensity>=0. else float(bool(state.wet))
	wet_film=move_toward(wet_film,minf(1.,rainfall*2.5),dt*(.22 if rainfall>0.02 else .013))
	bead_travel+=dt*smoothstep(.06,.8,wet_film)
	for cloth in cloth_materials: cloth.set_shader_parameter('wet',wet_film)
	for clear in glass_materials:
		clear.set_shader_parameter('wet',wet_film)
		clear.set_shader_parameter('glass_clock',glass_clock)
		clear.set_shader_parameter('bead_travel',bead_travel)
		clear.set_shader_parameter('rain_rate',rainfall)
	for side in ['left','right']:
		vent_angles[side]=move_toward(vent_angles[side],1.0 if bool(state.get('vents',{}).get(side,false)) else 0.0,dt*2.0)
		pose('cowl_vent_'+side,Vector3.UP,(1.0 if side=='left' else -1.0)*.95*vent_angles[side])
	update_top(j.top,bool(state.get('rearCurtainRolled',j.top=='curtains-up')))
	update_lamps(state)

	pose('accelerator',Vector3.RIGHT,float(controls.throttle)*0.3)
	pose('brake_pedal',Vector3.RIGHT,float(controls.brake)*0.3)
	pose('clutch_pedal',Vector3.RIGHT,float(controls.clutch)*0.3)
	pose('accelerator',Vector3.RIGHT,float(controls.throttle)*0.22)
	bonnet = move_toward(bonnet,1.0 if state.bonnet else 0.0,dt*1.8)
	gate = move_toward(gate,1.0 if state.tailgate else 0.0,dt*1.8)
	pose('bonnet',Vector3.RIGHT,bonnet*1.1)
	pose('tailgate',Vector3.UP,gate*-1.7)
	for side in ['left','right']:
		var wanted := bool(state.get('doorLeft' if side=='left' else 'doorRight',false))
		door_angles[side] = move_toward(door_angles[side],1.0 if wanted else 0.0,dt*1.5)
		pose('door_'+side,Vector3.UP,door_angles[side]*(-1.25 if side=='left' else 1.25))
	for side in ['left','right']: nodes['door_'+side].visible = state.get('doorsFitted',false)
	fuel_cap_open = move_toward(fuel_cap_open,1.0 if state.get('fuelCap',false) else 0.0,dt*2)
	if nodes.has('fuel_cap'):
		var cap_rest: Transform3D = rests.fuel_cap
		nodes.fuel_cap.transform = Transform3D(cap_rest.basis*Basis(Vector3.RIGHT,-fuel_cap_open*1.2),cap_rest.origin+Vector3(-.045,-.03,0)*fuel_cap_open)
	var paints := {'olive':Color('#56614d'),'ivory':Color('#d4d1b7'),'blue':Color('#526d82')}
	var base_paint:Color=paints.get(state.get('paint','olive'),paints.olive)
	for m in paint_materials:
		m.albedo_color=base_paint.darkened(.15*wet_film)
		m.roughness=lerpf(.29,.13,wet_film)
		m.clearcoat=lerpf(.4,1.,wet_film)
		m.clearcoat_roughness=lerpf(.22,.06,wet_film)
	if exhaust:
		var running: bool = j.engine=='running'
		var cranking: bool = j.engine=='cranking'
		var load: float = clampf(float(controls.throttle),0,1)
		if running and exhaust_previous_engine!='running': exhaust_start_boost=.7
		if running and load-exhaust_previous_throttle>.08: exhaust_load_boost=.4
		exhaust_start_boost=maxf(0,exhaust_start_boost-dt)
		exhaust_load_boost=maxf(0,exhaust_load_boost-dt)
		var transient := maxf(exhaust_start_boost/.7,exhaust_load_boost/.4)
		exhaust.emitting = running or cranking
		exhaust.amount_ratio = (.22+load*.28+transient*.4) if running else .12
		var plume := exhaust.process_material as ParticleProcessMaterial
		var cold := 1.0-clampf((float(j.coolant)-25)/50,0,1)
		plume.color = Color(.38,.39,.37,(.035+cold*.025+load*.055+transient*.20) if running else .045)
		plume.initial_velocity_min = .45+load*.35+transient*.2
		plume.initial_velocity_max = .7+load*.5+transient*.3
		exhaust_previous_engine=j.engine
		exhaust_previous_throttle=load
	get_node('VehicleDamage').update(state)
	get_node('CollisionEffects').trigger(state)
	update_battery_cable(bool(state.get('batteryConnected',true)))
	gear_visual.update_pose()
	cargo.visible = false
	if dial: dial.reading(float(j.gauges.speed),88213.6+float(j.gauges.odometer))
	for i in range(headlights.size()):
		headlights[i].visible = state.lights and float(j.charge)>1 and bool(state.get('batteryConnected',true)) and not j.broken.has('headlamp-'+('left' if i==0 else 'right'))

func setup_wipe_map()->void:
	wipe_times.fill(Color.BLACK)
	wipe_texture=ImageTexture.create_from_image(wipe_times)
	for material in glass_materials:
		if material.get_shader_parameter("windscreen"):material.set_shader_parameter("wipe_times",wipe_texture)
	for side in ["left","right"]:
		var blade:MeshInstance3D=nodes["wiper_blade_"+side]
		var bounds:=blade.get_aabb()
		var axis:=Vector3.ZERO
		var longest:=bounds.size.max_axis_index()
		axis[longest]=bounds.size[longest]*.5
		blade_ends.append([blade,bounds.get_center()-axis,bounds.get_center()+axis])
	update_wipers(0.,false)
	for blade in blade_ends:previous_blades.append(blade_pixels(blade))

func blade_pixels(blade:Array)->PackedVector2Array:
	var pane:MeshInstance3D=nodes.windscreen_pane
	var bounds:=pane.get_aabb()
	var result:=PackedVector2Array()
	for endpoint in [blade[1],blade[2]]:
		var p:Vector3=pane.to_local(blade[0].to_global(endpoint))-bounds.position
		result.append(Vector2(p.x/bounds.size.x*192.,(1.-p.y/bounds.size.y)*64.))
	return result

func update_wipe_map()->void:
	for i in blade_ends.size():
		var current:=blade_pixels(blade_ends[i])
		var prev:PackedVector2Array=previous_blades[i]
		var steps:=maxi(1,ceili(maxf(prev[0].distance_to(current[0]),prev[1].distance_to(current[1]))))
		for k in range(1,steps+1):
			var t:=float(k)/steps
			var a:=prev[0].lerp(current[0],t)
			var b:=prev[1].lerp(current[1],t)
			var count:=maxi(1,ceili(a.distance_to(b)))
			for j in range(count+1):
				var pixel:=Vector2i(a.lerp(b,float(j)/count))
				if Rect2i(0,0,191,63).has_point(pixel):wipe_times.fill_rect(Rect2i(pixel,Vector2i(2,2)),Color(glass_clock,0,0))
		previous_blades[i]=current
	wipe_texture.update(wipe_times)

func update_wipers(dt: float, requested: bool) -> void:
	# Finish the current cycle before parking; enabling begins at the parked angle.
	if requested or wiper_phase>0.0:
		var previous := wiper_phase
		wiper_phase = fposmod(wiper_phase+dt*.72,1.0)
		if not requested and wiper_phase<previous: wiper_phase = 0.0
	var angle := lerpf(-1.42,.07,pow(sin(PI*wiper_phase),2))
	var normal := Vector3(0,-.16,1).normalized()
	for side in ['left','right']: pose('wiper_'+side,normal,angle)

func update_top(top: String,rear_rolled: bool = false) -> void:
	var roofed := top=='full' or top=='curtains-up'
	var rolled := top=='curtains-up'
	if nodes.has('canvas_roof'): nodes.canvas_roof.visible = roofed
	if nodes.has('roof_front_header'): nodes.roof_front_header.visible = roofed
	for side in ['left','right','rear']:
		var up: bool = rear_rolled if side=='rear' else rolled
		if nodes.has('curtain_'+side): nodes['curtain_'+side].visible = roofed and not up
		if nodes.has('curtain_roll_'+side): nodes['curtain_roll_'+side].visible = roofed and up
	if nodes.has('hood_frame'): nodes.hood_frame.visible = top!='off'

func update_lamps(state: Dictionary) -> void:
	var j: Dictionary = state.jeep
	var blink := sin(elapsed*PI*3)>0
	for part in light_materials:
		var m: StandardMaterial3D = light_materials[part]
		var intensity := 0.0
		var color := Color('#fff0c8')
		if 'headlamp' in part.to_lower(): intensity = 3.0 if state.lights and j.charge>1 else 0.0
		if 'parking_front_' in part: intensity = .55 if state.lights else 0.0
		if 'tail_lamp' in part.to_lower():
			color = Color('#ff2a1a')
			intensity = 2.4 if state.controls.brake>0.1 else 0.9 if state.lights else 0.0
		if 'indicator_' in part:
			color = Color('#ff9a20')
			intensity = 2.5 if state.get('indicator','none') in part and state.controls.key!='off' and blink else 0.0
		if 'glow' in part:
			color = Color('#ff9a20')
			intensity = 2.5 if state.controls.key=='heat' else 0.0
		var side := 'left' if 'left' in part else 'right'
		var broken_part := ('headlamp-' if 'headlamp' in part else 'indicator-front-' if 'indicator_' in part or 'parking_front_' in part else 'tail-lamp-' if 'tail_lamp' in part else '')+side
		if j.broken.has(broken_part): intensity = 0.0
		if not bool(state.get('batteryConnected',true)) or float(j.charge)<=1: intensity = 0.0
		m.emission = color
		m.emission_energy_multiplier = intensity

func update_battery_cable(connected: bool) -> void:
	if not nodes.has('positive_cable') or connected==battery_was_connected: return
	var cable: MeshInstance3D = nodes.positive_cable
	if not positive_mesh: positive_mesh = cable.mesh
	if connected: cable.mesh = positive_mesh
	else:
		var result := ArrayMesh.new()
		for i in range(positive_mesh.get_surface_count()):
			var arrays := positive_mesh.surface_get_arrays(i)
			var vertices: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX].duplicate()
			for j in range(vertices.size()):
				var weight := smoothstep(.9,1.1,vertices[j].y)
				vertices[j] += Vector3(.045,.08,.035)*weight
			arrays[Mesh.ARRAY_VERTEX] = vertices
			result.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
			result.surface_set_material(i,positive_mesh.surface_get_material(i))
		cable.mesh = result
	battery_was_connected = connected
