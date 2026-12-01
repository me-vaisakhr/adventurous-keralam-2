extends Node3D

# Models and articulated poses come from the reference game client.
const FOLDER := "res://assets/livestock/"
const PREMISES := {0: Vector2(5.8, 3.6), 1: Vector2(8, -7), 2: Vector2(-12, -10), 4: Vector2(6, -5)}

# These small grazing and foraging patches sit across the lane from the workshop,
# outside the carriageway and the gated approaches. Coordinates are relative to its front.
const VERGE := {
	"cat": Vector3(3.2,0,10.2), "dog": Vector3(8.6,0,10.8),
	"hen_buff": Vector3(12.8,0,10.5), "rooster": Vector3(14.7,0,11.0),
	"cow": Vector3(19.0,0,11.8)
}
const BIRD_POSES := ["peck","peck","scratch","preen","stand"]
const GRAZING_POSES := ["graze","graze","chew","stand"]
const IDLE_POSES := {
	"cat": ["sit","groom","stand"], "dog": ["sniff","sit","stand"],
	"rooster": ["crow","peck","scratch","stand"],
	"hen_buff": BIRD_POSES, "hen_red": BIRD_POSES
}
const YardBehavior := preload("res://scripts/yard_animal_behavior.gd")
const Steering = preload("res://scripts/livestock_steering.gd")
const RADII := {"cow":.77,"ox":.83,"calf":.45,"dog":.46,"cat":.32,"rooster":.35,"hen_red":.24,"hen_buff":.24}
# Standing model bounds in local metres. The meshes face +X, with the origin
# at the feet. Calf dimensions include its instance scale.
const CONTACT_BOUNDS := {
	"cow": AABB(Vector3(-.64,0,-.25), Vector3(1.65,1.02,.50)),
	"ox": AABB(Vector3(-.91,0,-.37), Vector3(2.10,1.61,.74)),
	"calf": AABB(Vector3(-.40,0,-.15), Vector3(1.02,.63,.30)),
	"dog": AABB(Vector3(-.48,0,-.10), Vector3(.98,.82,.20)),
	"cat": AABB(Vector3(-.46,0,-.08), Vector3(.76,.40,.16)),
	"rooster": AABB(Vector3(-.56,0,-.15), Vector3(.82,.60,.30)),
	"hen_red": AABB(Vector3(-.35,0,-.13), Vector3(.58,.46,.26)),
	"hen_buff": AABB(Vector3(-.30,0,-.12), Vector3(.50,.40,.24)),
}
# Tint and saturation keep the vertex-painted markings visible in every coat.
const COATS := [
	Vector4(1.,1.,1.,1.), Vector4(.43,.42,.43,.22), Vector4(1.55,1.30,1.02,.48),
	Vector4(1.22,.75,.52,.80), Vector4(.78,.60,.44,.56), Vector4(1.04,1.02,.94,.10)
]
static var coat_materials: Dictionary = {}
var roadside := false
var sense_time := 0.
var sense_elapsed := 0.
var previous_positions: Dictionary = {}
var still_times: Dictionary = {}
var stimuli: Array[Dictionary] = []
var scenery
var home_slot := -1
var flock: Array[Dictionary] = []
var rng := RandomNumberGenerator.new()
var appearance_rng := RandomNumberGenerator.new()
var birds := false
var sheltered := false
var weather_timer := 0.

static func install(home) -> void:
	if home.slot != 5 and not PREMISES.has(home.slot):
		return
	var yard = new()
	yard.name = "HomesteadLivestock"
	yard.scenery = home.scene
	yard.home_slot = home.slot
	yard.roadside = home.slot == 5
	yard.birds = home.slot in [0,4]
	# Independent streams keep coat and roster choices stable as behavior evolves.
	yard.rng.seed = 5279 + home.slot
	yard.appearance_rng.seed = hash([home.scene.life.livestock_seed, home.slot])
	var offset: Vector2 = PREMISES.get(home.slot, Vector2.ZERO)
	var x: float = home.front.x + offset.x
	var z: float = home.front.z + offset.y
	home.add_child(yard)
	yard.position = Vector3(x, home.scene.height_at(x, z), z)
	yard.build(home.slot)
	if yard.flock.any(func(m): return m.id in YardBehavior.CATTLE):
		yard.scenery.life.before_store.connect(yard.record_needs)

func record_needs() -> void:
	var home: Dictionary = scenery.life.home_changes.get(str(home_slot),{})
	var cattle: Dictionary = {}
	for m in flock:
		if m.id in YardBehavior.CATTLE:
			cattle[m.id] = Vector2(m.get("thirst",.18),m.get("fatigue",0.))
	if not cattle.is_empty():
		home["cattle_needs"] = cattle
		scenery.life.home_changes[str(home_slot)] = home

func _exit_tree() -> void:
	if home_slot>=0 and scenery and scenery.life.before_store.is_connected(record_needs):
		record_needs()
		scenery.life.before_store.disconnect(record_needs)

func asset(id: String) -> Node3D:
	var packed: PackedScene = load(FOLDER + id + ".glb")
	var node: Node3D = packed.instantiate()
	add_child(node)
	return node

func ground(at: Vector3) -> float:
	var terrain:float=scenery.height_at(position.x + at.x, position.z + at.z) - position.y
	if not roadside and not birds and absf(at.x)<2.15 and absf(at.z)<1.70:
		return lerpf(terrain,.20,smoothstep(-1.70,-1.32,at.z))
	return terrain

func collision_box(parent: Node3D, at: Vector3, size: Vector3) -> void:
	var shape := BoxShape3D.new()
	shape.size = size
	var collider := CollisionShape3D.new()
	collider.shape = shape
	parent.add_child(collider)
	collider.position = at

func fixed_box(at: Vector3, size: Vector3) -> void:
	var body := StaticBody3D.new()
	add_child(body)
	collision_box(body, at, size)
	var p := position + at
	scenery.register_proxy({"kind":"wall","box":{"minX":p.x-size.x*.5,"maxX":p.x+size.x*.5,"minZ":p.z-size.z*.5,"maxZ":p.z+size.z*.5},"minY":p.y-size.y*.5,"maxY":p.y+size.y*.5},"home/%d/livestock"%home_slot)

func build(slot: int) -> void:
	sheltered = shelter_time()
	if roadside:
		var candidates := VERGE.keys()
		var count := appearance_rng.randi_range(1,2)
		for i in count:
			var id: String=candidates.pop_at(appearance_rng.randi_range(0,candidates.size()-1))
			var spot: Vector3 = VERGE[id]
			animal(id, spot, spot + Vector3(.35,0,.35))
	elif birds:
		asset("coop")
		fixed_box(Vector3(0,.76,.03), Vector3(1.70,.70,.85))
		var count := appearance_rng.randi_range(2,3)
		for i in count:
			var bird := "hen_red" if i == 0 else "hen_buff"
			if slot==0 and i==count-1:
				bird="rooster"
			elif i == 2:
				bird = ["rooster","hen_buff","hen_red"][appearance_rng.randi_range(0,2)]
			var x := float(i) - (count-1)*.5
			animal(bird, Vector3(x*.48,0,-1.5-i*.33), Vector3(x*.60,.68,.14 if i==1 else -.10))
	else:
		preload("res://scripts/cattle_shelter.gd").new().build(self,slot==1)
		var trough := asset("trough")
		trough.position = Vector3(1.6,0,-2.9)
		trough.position.y = ground(trough.position)
		fixed_box(trough.position+Vector3.UP*.20, Vector3(1.20,.40,.50))
		animal("cow" if slot == 1 else "ox", Vector3(-.54,0,-2.1), Vector3(-.26 if slot==1 else .18,0,-.12))
		if slot==1:
			animal("calf",Vector3(.65,0,-2.7),Vector3(1.,0,-.28))
		scenery.rain_shelter(position+Vector3.UP*2.24, Vector2(4.8,3.4))
	if slot == 1:
		animal("cat",Vector3(2.3,0,2.),Vector3(2.5,0,1.3))
	var guard_home := 0 if int(scenery.life.livestock_seed) % 2 == 0 else 4
	if slot in [0,2,4]:
		# The family dog at this hut patrols the front yard beside the low porch wall.
		var spot:=Vector3(-3.5,0,-3.1)
		if slot==4:
			spot=to_local(get_parent().front+Vector3(3.5,0,2.6))
		animal("dog",spot,spot+Vector3(-.3,0,1.6))
		flock.back().temperament = "territorial" if slot==guard_home else "friendly" if slot==2 else "calm"

func animal(id: String, start: Vector3, bed: Vector3) -> void:
	var coat_index := appearance_rng.randi_range(0,COATS.size()-1)
	var piebald := id == "cow" and appearance_rng.randf() < .5
	var model := asset("cow_piebald" if piebald else id)
	# Vertex-painted coats carry their markings on each articulated surface.
	for mesh in model.find_children("*", "MeshInstance3D", true, false):
		for surface in mesh.mesh.get_surface_count():
			var material: StandardMaterial3D = mesh.mesh.surface_get_material(surface)
			if material and mesh.mesh.surface_get_format(surface) & Mesh.ARRAY_FORMAT_COLOR:
				material.vertex_color_use_as_albedo = true
				var part:=String(mesh.name)
				if not material.albedo_texture and not ("_hoof_" in part or "_horn_" in part or "Eyelid" in part or "_foot_" in part or "_shank_" in part):
					var feathered := poultry(id)
					var key := Vector2i(coat_index,int(feathered))
					if not coat_materials.has(key):
						var coat := ShaderMaterial.new()
						coat.shader = preload("res://scripts/animal_coat.gdshader")
						coat.set_shader_parameter("plumage",feathered)
						coat.set_shader_parameter("coat_palette",COATS[coat_index])
						coat_materials[key] = coat
					mesh.set_surface_override_material(surface,coat_materials[key])
	var bovine := id in ["cow","ox","calf"]
	var body := AnimatableBody3D.new()
	body.name = id.capitalize()
	body.sync_to_physics = false
	body.add_to_group(&"village_animals")
	body.set_meta(&"contact_radius",float(RADII[id]))
	add_child(body)
	model.reparent(body, false)
	if id=="calf":model.scale=Vector3.ONE*.62
	var bounds: AABB = CONTACT_BOUNDS[id]
	collision_box(body, bounds.get_center(), bounds.size)
	body.position = bed if sheltered else start
	if not (birds and poultry(id) and sheltered):
		body.position.y = ground(body.position)
	body.rotation.y = rng.randf_range(-PI,PI)
	var player := model.find_child("AnimationPlayer", true, false) as AnimationPlayer
	for clip in player.get_animation_list():
		player.get_animation(clip).loop_mode = Animation.LOOP_NONE if clip in ["hop","lie_down","rise","jump_up","jump_down"] else Animation.LOOP_LINEAR
	var rest := "loaf" if id=="cat" else resting_pose()
	if roadside:
		rest = {"cat":"loaf","dog":"lie","cow":"lie"}.get(id,"stand")
	var member := {"id":id,"coat":coat_index,"piebald":piebald,"start":start,"rest":rest,"body":body,"player":player,"bed":bed,"target":body.position,"timer":rng.randf_range(.8,2.7),"walking":false,"roosting":sheltered}
	member.merge({"radius":float(RADII[id]),"speed":.5,"mode":"idle","alarm":0.,"hop":0.,"hop_wait":0.,"pursuit":0.,"temperament":"calm","model":model,"focus":Vector3.ZERO})
	if bovine:
		var saved: Variant = scenery.life.home_changes.get(str(home_slot),{}).get("cattle_needs",{}).get(id,Vector2(.18,0.))
		if saved is Vector2 and saved.is_finite():
			member.thirst=clampf(saved.x,0.,1.)
			member.fatigue=clampf(saved.y,0.,1.)
		# Stagger the first low and the calf's reply after the yard wakes.
		member.voice_wait = rng.randf_range(8., 14.) if id == "calf" else rng.randf_range(3., 7.)
	if id=="dog":
		member.rest="lie"
		rest="lie"
	var head_mesh:=model.find_child("*_head_*",true,false)
	if head_mesh:
		var joint:Node3D=head_mesh.get_parent()
		var accessory:PackedScene
		if id in ["cow","ox"]:
			accessory=preload("res://assets/livestock/mookukayar.glb")
		elif id=="cat" and not roadside:
			accessory=preload("res://assets/livestock/house_cat_bell.glb")
		elif id=="dog":
			accessory=preload("res://assets/livestock/dog_collar.glb")
		if accessory:
			if id in ["dog","cat"]:
				preload("res://scripts/pet_collar.gd").attach(model,id,accessory)
			else:joint.add_child(accessory.instantiate())
		member.head_joint=joint
		member.head_base=joint.quaternion
		member.look_yaw=0.
		member.scan_yaw=0.
		member.scan_time=rng.randf_range(1.,3.)
	prepare_tail(member)
	player.callback_mode_process=AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	flock.append(member)
	pose(member, rest if sheltered else "stand")

func shelter_time() -> bool:
	var hour := fposmod(scenery.life.days*24.+16.,24.)
	return hour < 6. or hour >= 19. or scenery.rain_intensity >= .65

func resting_pose() -> String:
	return "perch" if birds else "lie"

func pose(member: Dictionary, clip: String) -> void:
	if member.get("posture","")!="": return
	if member.hop>0. and clip!="hop": return
	if clip not in ["walk","trot","gallop","run"]: member.player.speed_scale=1.
	if member.player.current_animation != clip:
		member.player.play(clip, .18)

func poultry(id: String) -> bool:
	return id=="rooster" or id.begins_with("hen_")

func flat(v: Vector3) -> Vector3:
	return Vector3(v.x,0,v.z)

func track_actor(actor: Node3D, vehicle: bool, horn: bool, measured_speed: float=-1.) -> void:
	var at:=to_local(actor.global_position)
	var last:Vector3=previous_positions.get(actor.get_instance_id(),at)
	var velocity:=flat(at-last)/maxf(sense_elapsed,.01)
	var actor_id:=actor.get_instance_id()
	previous_positions[actor_id]=at
	var speed:=velocity.length() if measured_speed<0. else measured_speed
	still_times[actor_id]=float(still_times.get(actor_id,0.))+sense_elapsed if speed<.15 else 0.
	stimuli.append({"at":at,"still":still_times[actor_id],"velocity":velocity,"speed":speed,"vehicle":vehicle,"horn":horn})

func collect_stimuli() -> void:
	stimuli.clear()
	var game: Node = scenery.get_parent()
	if not game or not ("walker" in game) or not game.adventure_ready:
		return
	if game.policy.is_on_foot():
		track_actor(game.walker,false,false,game.walker.velocity.length())
	for resident in get_tree().get_nodes_in_group("village_residents"):
		if resident.is_visible_in_tree():
			track_actor(resident,false,false)
	var honking:bool=game.policy.mode==game.policy.Mode.DRIVING and game.focused and game.connected and not game.menu_open and not game.dashboard_pointer and not game.adventure_hud.is_map_open() and game.is_held(KEY_H) and game.state.get("batteryConnected",true) and float(game.state.get("jeep",{}).get("charge",0.))>1.
	track_actor(game.jeep,true,honking,absf(float(game.state.get("jeep",{}).get("speed",0))))
	sense_elapsed=0.

# The pets have continuous skinned coats. Their SkinBone indices mirror the
# numbered articulation joints. Cattle tails and poultry fans are rigid meshes.
func prepare_tail(m: Dictionary) -> void:
	var joints: Array[Node3D] = []
	var bones: Array[int] = []
	var bases: Array[Quaternion] = []
	var skin: Skeleton3D
	if m.id in ["cat", "dog"]:
		var rigs: Array = m.model.find_children("*", "Skeleton3D", true, false)
		if not rigs.is_empty(): skin = rigs[0]
	for segment: Node3D in m.model.find_children("*_tail_*", "Node3D", true, false):
		if not String(segment.name).get_slice("_", 2).is_valid_int() or String(segment.name).ends_with("_local_scale"):
			continue
		var joint: Node3D = segment if poultry(m.id) else segment.get_parent()
		var bone := -1
		if skin:
			bone = skin.find_bone("SkinBone" + String(joint.name).get_slice("_", 1))
		joints.append(joint)
		bones.append(bone)
		bases.append(skin.get_bone_pose_rotation(bone) if bone >= 0 else joint.quaternion)
	m.tail = {"joints":joints, "bones":bones, "bases":bases, "skin":skin,
		"phase":rng.randf_range(0., TAU), "swat":0., "wait":rng.randf_range(.3, 1.3),
		"side":1., "lift":0., "amplitude":0.}

func update_tail(m: Dictionary, dt: float) -> void:
	var t: Dictionary = m.tail
	var resting: bool = m.player.current_animation in ["lie","lie_down","rise","loaf","perch"]
	var rate := 1.1
	var amplitude := .09
	var lift := 0.
	var swat := 0.
	if m.id == "cat":
		var greeting: bool = m.mode == "greet"
		rate = 4. if m.alarm > 0. else 1.7
		amplitude = .11 if greeting else .07
		lift = -.95 if greeting else .32 if m.alarm > 0. else 0.
	elif m.id == "dog":
		var friendly: bool = m.temperament == "friendly" and m.mode in ["watch", "follow"]
		rate = 10. if friendly else 6. if m.walking else 2.
		amplitude = .29 if friendly else .07 if m.mode == "pursue" else .13
		lift = .83 if m.alarm > 0. else -.24 if friendly else 0.
	elif poultry(m.id):
		rate = 4.8 if m.walking else 1.8
		amplitude = .12 if m.player.current_animation in ["peck","scratch","crow"] else .046
	else:
		t.wait = maxf(0., t.wait - dt)
		var side := signf(float(m.body.get_meta("insect_side", 0)))
		if side != 0. and t.wait <= 0. and t.swat <= 0.:
			t.side = side
			t.swat = .58
			t.wait = rng.randf_range(1.4, 3.)
			m.body.set_meta("tail_swat_time", Time.get_ticks_msec())
		if t.swat > 0.:
			var progress := 1. - float(t.swat) / .58
			swat = sin(progress*PI) * sin(progress*PI*1.40) * float(t.side)
			t.swat = maxf(0., t.swat - dt)
		amplitude = .075
	t.phase = fmod(t.phase + dt * rate, TAU)
	t.amplitude = move_toward(t.amplitude, amplitude * (.24 if resting else 1.), dt)
	t.lift = move_toward(t.lift, lift, dt*2.)
	var skin: Skeleton3D = t.skin
	for i in t.joints.size():
		var joint: Node3D = t.joints[i]
		var bone: int = t.bones[i]
		var base: Quaternion = skin.get_bone_pose_rotation(bone) if bone >= 0 else joint.quaternion
		t.bases[i] = base
		var u := float(i)/maxf(1., t.joints.size()-1.)
		var bend := float(t.amplitude)*sin(t.phase-u*1.8)
		var pitch := float(t.lift)*(.54 if i==0 else .075)
		if poultry(m.id):
			pitch += .5*bend
		else:
			bend = bend*(2. if i==0 else .55) + swat*(.83 if i==0 else .13)
		var rotation := base * Quaternion(Vector3.RIGHT,bend) * Quaternion(Vector3.BACK,pitch)
		if bone >= 0: skin.set_bone_pose_rotation(bone, rotation)
		else: joint.quaternion = rotation

func update_gaze(m: Dictionary, dt: float) -> void:
	Steering.align_to_ground(self,m,dt)
	var t: Dictionary = m.tail
	for i in t.joints.size():
		if t.bones[i] >= 0: t.skin.set_bone_pose_rotation(t.bones[i],t.bases[i])
		else: t.joints[i].quaternion = t.bases[i]
	var head: Node3D = m.get("head_joint")
	if head: head.quaternion=m.head_base
	m.player.advance(dt)
	update_tail(m,dt)
	if not head: return
	m.head_base=head.quaternion
	var yaw:=0.
	if m.mode in ["watch","follow","pursue","greet","track_squirrel","drinking"]:
		var offset:=flat(m.focus-m.body.position)
		yaw=clampf(wrapf(-atan2(offset.z,offset.x)-m.body.rotation.y,-PI,PI),-.68,.68)
	elif m.player.current_animation=="stand":
		m.scan_time-=dt
		if m.scan_time<=0.:
			m.scan_yaw=rng.randf_range(-.65,.65)
			m.scan_time=rng.randf_range(.95,2.9)
		yaw=m.scan_yaw
	m.look_yaw=move_toward(m.look_yaw,yaw,dt*2.6)
	var pitch := 0.
	if m.mode=="track_squirrel":
		var offset: Vector3 = m.focus-m.body.position-Vector3.UP*.29
		pitch = clampf(atan2(offset.y,maxf(.05,flat(offset).length())),-.22,.60)
	m.look_pitch = move_toward(float(m.get("look_pitch",0.)),pitch,dt*1.9)
	head.quaternion=Quaternion(Vector3.UP,m.look_yaw)*Quaternion(Vector3.BACK,m.look_pitch)*Quaternion(m.head_base)

func perceive(m: Dictionary, at: Vector3, reach: float, heard: bool, target_tolerance: float=1.1) -> bool:
	var offset := flat(at-m.body.position)
	if offset.length_squared()>reach*reach:
		return false
	if heard:
		return true
	if offset.length()>1.2 and m.body.basis.x.rotated(Vector3.UP,m.get("look_yaw",0.)).dot(offset.normalized()) < -.65:
		return false
	var eyes: Vector3 = m.body.global_position+Vector3.UP*maxf(.25,m.radius)
	var query:=PhysicsRayQueryParameters3D.create(eyes,to_global(at)+Vector3.UP*.48)
	query.exclude=[m.body.get_rid()]
	var hit:=get_world_3d().direct_space_state.intersect_ray(query)
	return hit.is_empty() or hit.position.distance_to(query.to)<target_tolerance

func destination(m: Dictionary, point: Vector3) -> Vector3:
	var origin: Vector3=m.start
	var range_x:=6.0 if roadside or m.id=="dog" else 2.5
	var range_z:=2.8 if roadside else 2.3
	return Vector3(clampf(point.x,origin.x-range_x,origin.x+range_x),0,clampf(point.z,origin.z-range_z,origin.z+range_z))

func visit_litter(m: Dictionary) -> bool:
	for site: Node3D in get_tree().get_nodes_in_group(&"garden_litter"):
		if not site.get_meta("worms_available",false): continue
		var at := flat(to_local(site.global_position))
		if flat(at-destination(m,at)).length()>.12 or not open_ground(m,at): continue
		m.litter_site=site
		go(m,at,"worm_forage",.43)
		return true
	return false

# Remember individual feeding patches and patrol stops, including fruitless visits.
func choose_activity(m: Dictionary) -> void:
	if m.has("alarm_return"):
		var back:Vector3=m.alarm_return
		m.erase("alarm_return")
		go(m,back,"alarm_return",.48)
		return
	if YardBehavior.cattle_activity(self,m): return
	if m.id in ["cat","dog"] and float(m.get("perch_wait",0.))<=0.:
		m.perch_wait=rng.randf_range(14.,26.)
		if approach_wall(m): return
	var offsets: Array
	var mode: String
	if m.id=="dog":
		offsets=[Vector3(2.8,0,.6),Vector3(-2.4,0,.9),Vector3(.5,0,-1.3),Vector3(1.6,0,-1.4)]
		mode="patrol"
	elif poultry(m.id):
		if visit_litter(m): return
		offsets=[Vector3(.8,0,-.7),Vector3(-1.4,0,-.4),Vector3(.1,0,-1.25),Vector3(1.4,0,.3)]
		mode="forage"
	elif m.id=="cat":
		offsets=[Vector3(-1.,0,.75),Vector3(.4,0,-1.4),Vector3(-1.7,0,-.55),Vector3(1.2,0,.6)]
		mode="explore"
	else:
		offsets=[Vector3(-1.35,0,-1.),Vector3(.4,0,-1.35),Vector3(-1.3,0,.55),Vector3(1.4,0,-.4)]
		mode="graze"
	var recent: Array=m.get("recent_sites",[])
	var first:=rng.randi_range(0,offsets.size()-1)
	for i in offsets.size():
		var index: int=(first+i)%offsets.size()
		if index in recent: continue
		var site:=destination(m,m.start+offsets[index])
		if mode=="graze" and YardBehavior.reserved(self,m,site): continue
		if not open_ground(m,site): continue
		recent.append(index)
		if recent.size()>2: recent.pop_front()
		m.recent_sites=recent
		go(m,site,mode,.43 if poultry(m.id) else .85 if m.id=="dog" else .49)
		return
	# Reconsider earlier places when the remaining sites are occupied.
	if not recent.is_empty(): recent.pop_front()
	m.recent_sites=recent
	m.timer=rng.randf_range(1.,2.5)

func open_ground(m: Dictionary, site: Vector3) -> bool:
	var world:=to_global(Vector3(site.x,ground(site),site.z))
	var p:=Steering.planar(world)
	Steering.refresh_obstacles(self,m,p)
	return Steering.clearance(self,m,p,world.y,scenery.get_parent())>.04

func approach_wall(m: Dictionary) -> bool:
	var home=get_parent()
	if not home or not ("yard" in home): return false
	var best:=INF
	var spot: Dictionary={}
	var surfaces:Array=home.yard.porch_caps.duplicate()
	if home.kind!="hut":
		surfaces.append_array(home.yard.panels)
	for panel in surfaces:
		if panel.fallen: continue
		var top:=to_local(panel.at)
		var distance:=flat(m.body.position-top).length()
		if distance>=best or distance>4.: continue
		if panel.has("proxy"):
			var obstacle:Dictionary=scenery.collision_obstacles[panel.proxy]
			top.y=float(obstacle.maxY)-global_position.y+.046
		var axis:Vector3=panel.axis
		var normal:=Vector3(-axis.z,0,axis.x)
		if normal.dot(m.body.position-top)<0.: normal=-normal
		if not panel.has("proxy"): top+=normal*.12
		var foot:=top+normal*(1.05 if m.id=="dog" else .94)
		foot.y=ground(foot)
		var height:=top.y-foot.y
		if height>(.94 if m.id=="dog" else 1.72) or height<.25: continue
		if flat(destination(m,foot)-foot).length()>.1 or not open_ground(m,foot): continue
		var candidate:={"foot":foot,"top":top,"axis":axis,"panel":panel}
		if not cap_clear(m,candidate): continue
		best=distance
		spot=candidate
	if spot.is_empty(): return false
	m.wall=spot
	go(m,spot.foot,"perch_approach",.68)
	return true

func cap_clear(m:Dictionary, wall:Dictionary)->bool:
	var world:=to_global(wall.top)
	var point:=Steering.planar(world)
	Steering.refresh_obstacles(self,m,point)
	return Steering.clearance(self,m,point,world.y,scenery.get_parent())>=0.

func start_wall_jump(m: Dictionary, up: bool) -> void:
	m.walking=false
	m.walk_velocity=Vector2.ZERO
	m.mode="jump_up" if up else "jump_down"
	m.jump_time=0.
	m.jump_from=m.body.position
	m.jump_to=m.wall.top if up else m.wall.foot
	var travel:Vector3=m.jump_to-m.jump_from
	m.jump_heading=-atan2(travel.z,travel.x)
	# Choose the shorter turn along the narrow cap, and finish it before touchdown.
	var axis:Vector3=m.wall.axis
	var along:float=-atan2(axis.z,axis.x)
	if absf(angle_difference(m.jump_heading,along))>PI*.5: along+=PI
	m.land_heading=along if up else m.jump_heading
	m.jump_duration=(.78 if m.id=="dog" else .68)+.24*absf(travel.y)
	

func wall_motion(m: Dictionary, dt: float) -> bool:
	if m.mode=="perched":
		m.timer-=dt
		if m.timer<=0. or sheltered or m.wall.panel.fallen:
			if open_ground(m,m.wall.foot):
				start_wall_jump(m,false)
			elif m.timer <= -1.:
				for side in [-1.,1.]:
					var foot: Vector3=m.wall.foot+m.wall.axis*side*.7
					foot.y=ground(foot)
					if open_ground(m,foot):
						m.wall.foot=foot
						start_wall_jump(m,false)
						break
	elif m.mode not in ["jump_up","jump_down"]: return false
	if m.mode in ["jump_up","jump_down"]:
		var up:bool=m.mode=="jump_up"
		var turn:=angle_difference(m.body.rotation.y,m.jump_heading)
		# Turn with stepping feet before starting the crouch, including on descent.
		if m.jump_time==0. and absf(turn)>.07:
			m.body.rotation.y+=clampf(turn,-5.8*dt,5.8*dt)
			play_stride(m,.42)
			update_gaze(m,dt)
			return true
		if m.jump_time==0.:
			if up and (m.wall.panel.fallen or not cap_clear(m,m.wall)):
				m.mode="idle"
				m.timer=.8
				pose(m,"stand")
				return true
			if not up and not open_ground(m,m.jump_to):
				m.mode="perched"
				m.timer=.3
				pose(m,"sit")
				return true
			m.player.play(m.mode,.06)
			m.player.speed_scale=1./m.jump_duration
		m.jump_time+=dt
		var t:=clampf(float(m.jump_time)/m.jump_duration,0.,1.)
		# Physical travel only between hind-foot release and fore-foot contact.
		var air:=clampf((t-.20)/.50,0.,1.)
		var start:Vector3=m.jump_from
		var end:Vector3=m.jump_to
		var travel_y:=end.y-start.y
		var clearance:=.11 if m.id=="cat" else .15
		var rise:=sqrt(maxf(travel_y,0.)+clearance)
		var fall:=sqrt(maxf(-travel_y,0.)+clearance)
		var lift:=air*(rise+fall)
		var next:=start.lerp(end,air)
		next.y=start.y+lift*(2.*rise-lift)
		m.body.position=next
		m.body.rotation.y=lerp_angle(m.jump_heading,m.land_heading,smoothstep(.22,.90,air))
		update_gaze(m,minf(dt,maxf(0.,m.jump_duration-(m.jump_time-dt))))
		if t>=1.:
			m.player.speed_scale=1.
			if up:
				m.mode="perched"
				m.timer=rng.randf_range(4.,8.)
				pose(m,"sit")
			else:
				m.mode="idle"
				m.timer=1.
				m.perch_wait=rng.randf_range(16.,30.)
				pose(m,"stand")
	else:
		update_gaze(m,dt)
	m.model.rotation.x=0.
	m.model.rotation.z=0.
	return true

func go(m: Dictionary, at: Vector3, mode: String, speed: float) -> void:
	if m.mode!=mode or flat(m.target-at).length()>.5 or not m.walking:
		m.travel_time=0.
	if not m.walking: m.walk_velocity=Vector2.ZERO
	m.target=at
	m.mode=mode
	m.speed=speed
	m.walking=true

# Speeds correspond to one second of travel in the authored, in-place clips.
const GAITS := {
	"cat": {"walk":.49,"trot":1.25,"gallop":2.6},
	"dog": {"walk":.85,"trot":1.8,"gallop":3.5},
	"cow": {"walk":.50,"trot":1.55}, "ox": {"walk":.50,"trot":1.55},
	"calf": {"walk":.31,"trot":.961},
	"rooster":{"walk":.40,"run":1.20}, "hen_red":{"walk":.40,"run":1.20}, "hen_buff":{"walk":.40,"run":1.20}
}

func play_stride(m: Dictionary, speed: float) -> void:
	var gaits:Dictionary=GAITS[m.id]
	var clip: String="walk"
	for gait in gaits:
		if gait=="walk" or not m.player.has_animation(gait): continue
		var threshold:float=(float(gaits[gait])+float(gaits[clip]))*.5
		if m.player.current_animation==gait: threshold*=.88
		if speed>=threshold: clip=gait
	pose(m,clip)
	m.player.speed_scale=speed/float(gaits[clip])

func begin_posture(m: Dictionary, clip: String) -> void:
	m.posture=clip
	m.posture_time=m.player.get_animation(clip).length
	m.player.speed_scale=1.
	m.player.play(clip,0.)

func settling_posture(m: Dictionary, dt: float) -> bool:
	if m.get("posture","")=="":
		if m.player.current_animation=="lie" and m.player.has_animation("rise") and (m.walking or m.mode=="watch" or (not sheltered and m.mode!="resting_shade")):
			begin_posture(m,"rise")
		else:
			return false
	update_gaze(m,dt)
	m.posture_time-=dt
	if m.posture_time<=.00001:
		var lying:bool=m.posture=="lie_down"
		m.posture=""
		m.player.play("lie" if lying else "stand",0.)
	return true

func cover_for_cat(m: Dictionary, source: Vector3, fallback: Vector3) -> Vector3:
	if not m.has("cover"):
		var sites: Array[Node3D]=[]
		for plant in scenery.vegetation_nodes:
			if is_instance_valid(plant) and plant.get_meta("species","")=="chembarathi" and plant.global_position.distance_to(m.body.global_position)<12.:
				sites.append(plant)
		m.cover=sites
	var best:=INF
	var safe:=fallback
	for plant in m.cover:
		if not is_instance_valid(plant) or not plant.visible: continue
		var site:=to_local(plant.global_position)
		site+=flat(site-source).normalized()*.65
		if flat(destination(m,site)-site).length()>.2 or flat(site-source).length()<flat(m.body.position-source).length()+.6: continue
		var distance:=flat(site-m.body.position).length()
		if distance<best:
			best=distance
			safe=site
	return safe

func flee(m: Dictionary, source: Vector3) -> void:
	var away:=flat(m.body.position-source).normalized()
	if away.length_squared()<.1: away=m.body.basis.x
	var point:=destination(m,m.body.position+away*4.)
	if flat(point-m.body.position).length()<.65:
		var side:=Vector3(-away.z,0,away.x)
		var left:=destination(m,m.body.position+side*3.)
		var right:=destination(m,m.body.position-side*3.)
		point=left if left.distance_to(source)>right.distance_to(source) else right
	if m.id=="cat": point=cover_for_cat(m,source,point)
	if poultry(m.id) and m.hop_wait<=0.:
		m.hop=.52
		m.hop_wait=3.5
	m.alarm=1.4
	go(m,point,"flee",2.4 if poultry(m.id) else 3.5 if m.id in ["dog","cat"] else 1.65)

func notice(m: Dictionary) -> void:
	var strongest:Dictionary={}
	var highest:=-INF
	for candidate in stimuli:
		var delta:=flat(m.body.position-candidate.at)
		var motion:Vector3=candidate.get("velocity",Vector3.ZERO)
		var closing:=motion.dot(delta.normalized())
		var noisy:bool=candidate.horn or candidate.speed>2.5
		var radius:=13. if candidate.horn else 8. if noisy else 6.5 if candidate.speed>.25 else 3.8
		if candidate.vehicle and not noisy and candidate.speed<.2: continue
		if float(candidate.get("still",0.))>5. and delta.length()>2.3 and not noisy: continue
		if not perceive(m,candidate.at,radius,noisy): continue
		var priority:=float(candidate.horn)*12.+clampf(closing,-4.,4.)+radius-delta.length()
		if priority>highest:
			highest=priority
			strongest=candidate
	if not strongest.is_empty():
		var cue:=strongest
		var near:=flat(m.body.position-cue.at).length()
		var loud:bool=cue.horn or cue.speed>2.5
		var velocity:Vector3=cue.get("velocity",Vector3.ZERO)
		var closing:=velocity.dot(flat(m.body.position-cue.at).normalized())
		m.focus=cue.at
		var dog:bool=m.id=="dog"
		if dog:
			if cue.vehicle and (cue.horn and near<5. or closing>.8 and near<5.5):
				flee(m,cue.at)
			elif not cue.vehicle and m.temperament=="friendly" and near>1.8:
				go(m,destination(m,cue.at+flat(m.body.position-cue.at).normalized()*1.6),"follow",1.25)
			elif not cue.vehicle and m.temperament=="territorial" and near>2.2 and near<5.5 and m.pursuit<=0.:
				go(m,destination(m,cue.at+flat(m.body.position-cue.at).normalized()*1.8),"pursue",1.8)
				m.pursuit=5.
				animal_call(m)
			elif m.alarm<=0. and (m.mode!="pursue" or near<=2.2):
				m.walking=false
				m.mode="watch"
				m.timer=.85
			return
		elif m.id=="cat" and not sheltered and not cue.vehicle and cue.speed<.5 and near<=3. and m.alarm<=0.:
			if near>1.15:
				var stand_off:=flat(m.body.position-cue.at).normalized()
				go(m,destination(m,cue.at+stand_off*.95),"greet",.49)
			else:
				m.walking=false
				m.mode="greet"
				m.timer=.85
				pose(m,"stand")
			if near<=2.: animal_call(m)
		elif cue.horn or (loud and closing>-.25) or (closing>1.2 and near<3.5) or near < (1.0 if dog else 1.7 if poultry(m.id) else 2.2):
			flee(m,cue.at)
			if m.id=="rooster": YardBehavior.sound_alarm(self,m,cue.at)
		elif m.alarm<=0. and m.mode!="pursue":
			m.walking=false
			m.focus=cue.at
			m.mode="watch"
			m.timer=.65
		return
	for other in flock:
		if other==m: continue
		var distance:=flat(other.body.position-m.body.position).length()
		if m.id=="calf" and other.id=="cow" and distance>2.1 and m.mode not in ["trough","drinking","shade","resting_shade"] and m.alarm<=0. and not sheltered:
			m.focus=other.body.position
			go(m,destination(m,other.body.position+flat(m.body.position-other.body.position).normalized()*1.45),"follow",1.15)
			return
		if other.mode in ["pursue","flee"] and distance<3. and (poultry(m.id) or m.id=="cat") and perceive(m,other.body.position,3.,false):
			if other.id=="dog" or (poultry(other.id) and other.mode=="flee" and m.alarm<=0. and m.hop_wait<=0.):
				flee(m,other.body.position)
				return
		if m.id=="dog" and other.id=="cat" and other.mode=="flee" and m.alarm<=0. and m.pursuit<=0. and perceive(m,other.body.position,5.,false):
			m.focus=other.body.position
			go(m,destination(m,other.body.position),"pursue",2.1)
			m.pursuit=7.
			return

	YardBehavior.pet_notice(self,m)

func _physics_process(dt: float) -> void:
	weather_timer-=dt
	if weather_timer<=0.:
		sheltered=shelter_time()
		weather_timer=.5
	sense_elapsed+=dt
	sense_time-=dt
	var sense:=sense_time<=0.
	if sense:
		sense_time=rng.randf_range(.19,.29)
		collect_stimuli()
	for m in flock:
		YardBehavior.needs(self,m,dt)
		if m.id=="rooster": m.alarm_cooldown=maxf(0.,float(m.get("alarm_cooldown",0.))-dt)
		m.alarm=maxf(0.,m.alarm-dt)
		m.pursuit=maxf(0.,m.pursuit-dt)
		m.hop_wait=maxf(0.,m.hop_wait-dt)
		m.perch_wait=maxf(0.,float(m.get("perch_wait",0.))-dt)
		if not sheltered:
			m.voice_wait=maxf(0.,float(m.get("voice_wait",0.))-dt)
			if m.id in ["cow","ox","calf"] and m.voice_wait<=0. and m.player.current_animation not in ["lie","lie_down","rise"]:
				animal_call(m)
		if m.id in ["cat","dog"] and wall_motion(m,dt): continue
		if m.roosting!=sheltered:
			m.roosting=sheltered
			m.mode="idle"
			m.walking=false
			m.timer=0.
			if birds and poultry(m.id) and not sheltered:
				go(m,Vector3(m.bed.x,0,-1.5),"leave",.55)
			elif not sheltered:
				go(m,m.start,"leave",.65)
		if sense: notice(m)
		if settling_posture(m,dt): continue
		var airborne:bool=m.hop>0.
		if airborne:
			pose(m,"hop")
			m.hop=maxf(0.,m.hop-dt)
			var phase:=1.-float(m.hop)/.52
			m.model.position.y=1.52*phase*(1.-phase)
		if m.walking:
			m.travel_time=float(m.get("travel_time",0.))+dt
			var arrived:=Steering.step(self,m,dt,m.speed)
			if not airborne: play_stride(m,m.get("stride_speed",0.))
			if (arrived or m.travel_time>(1.4 if m.mode=="pursue" else 12.)) and not airborne:
				if arrived and m.mode=="perch_approach" and not sheltered and not m.wall.panel.fallen:
					start_wall_jump(m,true)
					continue
				var activity:String=m.mode
				m.walking=false
				m.mode="idle"
				m.timer=rng.randf_range(.4,1.) if not sheltered else 0.
				m.player.speed_scale=1.
				if arrived and YardBehavior.settle(self,m,activity):
					pass
				elif arrived and activity=="worm_forage":
					var site: Node3D=m.litter_site
					if is_instance_valid(site) and m.body.global_position.distance_to(site.global_position)<.55 and site.get_parent().take_worm(site):
						pose(m,"peck")
						m.timer=1.5
					else: pose(m,"scratch")
				elif arrived and activity in ["forage","graze","patrol","explore"]:
					if activity=="graze": m.mode="feeding"
					var choices: Array=IDLE_POSES.get(m.id,GRAZING_POSES)
					var clip:String="sniff" if activity=="patrol" else choices[rng.randi_range(0,choices.size()-1)]
					pose(m,clip)
					m.timer=rng.randf_range(2.5,5.5)
					if m.id not in ["cow","ox","calf"] and (clip=="crow" or rng.randf()<.14): animal_call(m)
				else: pose(m,"stand")
			update_gaze(m,dt)
			continue
		if m.mode in ["watch","greet","track_squirrel","drinking"] and not airborne:
			var toward:=flat(m.focus-m.body.position)
			var error:=angle_difference(m.body.rotation.y,-atan2(toward.z,toward.x))
			if absf(error)>.55:
				var rotation_step:=Steering.turn_step(m,error,dt,2.8)
				var at:=Steering.planar(m.body.global_position)
				var feet:float=m.body.global_position.y
				var game=scenery.get_parent()
				var gap:=Steering.walker_gap(self,m,at,feet,m.body.rotation.y+rotation_step,game)
				if gap>=0. or gap>=Steering.walker_gap(self,m,at,feet,m.body.rotation.y,game):
					m.body.rotation.y+=rotation_step
					play_stride(m,absf(rotation_step)/dt*float(m.radius)*.55)
			else:
				pose(m,"graze" if m.mode=="drinking" else "stand")
				if m.mode=="drinking": m.thirst=maxf(0.,float(m.thirst)-dt*.25)
		update_gaze(m,dt)
		if airborne: continue
		m.timer-=dt
		if m.timer>0. or m.alarm>0.: continue
		m.mode="idle"
		if sheltered:
			if flat(m.body.position-m.bed).length()<.08:
				if m.rest=="lie" and m.player.current_animation!="lie" and m.player.has_animation("lie_down"):
					begin_posture(m,"lie_down")
				else: pose(m,m.rest)
			else:
				go(m,m.bed,"shelter",.7)
		else:
			choose_activity(m)

func animal_call(m: Dictionary) -> void:
	if sheltered or float(m.get("voice_wait",0.))>0.: return
	if preload("res://scripts/animal_voice.gd").play(m.body,m.id):
		m.voice_wait=rng.randf_range(20.,36.) if m.id in ["cow","ox","calf"] else rng.randf_range(10.,21.)
	else:
		m.voice_wait=1.
