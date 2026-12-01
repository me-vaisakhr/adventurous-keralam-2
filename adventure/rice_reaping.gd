extends Node3D
## One cut gathers standing stems in the left hand and draws the blade inwards.
## Mutate the field only when the stroke reaches the stems.
const Hill = preload("res://adventure/rice_hill.gd")
var action := ""
var target := {}
var elapsed := 0.0
var duration := 0.0
var contacted := false
var sickle := Node3D.new()
var stems := MeshInstance3D.new()
var binding := MeshInstance3D.new()

func _ready() -> void:
	add_child(sickle)
	var wood := StandardMaterial3D.new()
	wood.albedo_color = Color("#765236")
	wood.roughness = .86
	var grip := MeshInstance3D.new()
	var handle := CylinderMesh.new()
	handle.top_radius = .014
	handle.bottom_radius = .019
	handle.height = .16
	grip.mesh = handle
	grip.rotation.x = PI / 2.
	grip.material_override = wood
	sickle.add_child(grip)
	var metal := StandardMaterial3D.new()
	metal.albedo_color = Color("#878985")
	metal.metallic = .7
	metal.roughness = .44
	metal.cull_mode = BaseMaterial3D.CULL_DISABLED
	var strip := SurfaceTool.new()
	strip.begin(Mesh.PRIMITIVE_TRIANGLES)
	var prev_outer := Vector3.ZERO
	var prev_inner := Vector3.ZERO
	for i in 25:
		var t := i / 24.
		var a := lerpf(-PI/2., .77*PI, t)
		var outer := Vector3((1.+sin(a))*.122, .007*sin(PI*t), .078+.14*cos(a))
		var inner := outer + Vector3(-sin(a), .002, -cos(a))*.029*pow(1.-t,.55)
		if i > 0:
			for v in [prev_outer,prev_inner,outer,outer,prev_inner,inner]:
				strip.add_vertex(v)
		prev_outer = outer
		prev_inner = inner
	strip.generate_normals()
	var blade := MeshInstance3D.new()
	blade.mesh = strip.commit()
	blade.material_override = metal
	sickle.add_child(blade)
	sickle.hide()
	# Use actual ripe stems for loose cuttings. The field supplies bound sheaves.
	stems.mesh = Hill.build(5)
	var straw := StandardMaterial3D.new()
	straw.vertex_color_use_as_albedo = true
	straw.vertex_color_is_srgb = true
	straw.cull_mode = BaseMaterial3D.CULL_DISABLED
	stems.material_override = straw
	add_child(stems)
	stems.hide()
	var twine := TorusMesh.new()
	twine.inner_radius = .027
	twine.outer_radius = .032
	twine.rings = 16
	twine.ring_segments = 5
	binding.mesh = twine
	var fibre := StandardMaterial3D.new()
	fibre.albedo_color = Color("#83683c")
	binding.material_override = fibre
	stems.add_child(binding)
	binding.position.y = .29
	binding.hide()

func begin(game, kind:String, sample:Dictionary) -> void:
	if action != "" or not game.policy.is_on_foot() or game.walker.locked:
		return
	action = kind
	target = sample
	elapsed = 0.
	duration = 2.35 if kind == "cut-rice" else 2.8
	contacted = false
	game.set_menu(false)
	game.walker.lock(true)
	game.person.request_motion("Standing")
	game.tell("Gather the stems · draw the sickle" if kind == "cut-rice" else "Wrap the straw tie · lay the sheaf down",duration)

func update(game,dt:float) -> void:
	var field = game.world_extension.field
	var actor = game.person
	var carried:int = field.handful_count()
	if action == "":
		sickle.hide()
		var carrying:bool = game.policy.is_on_foot() and not game.walker.locked
		if carrying and carried > 0:
			var hand:Vector3 = actor.world_point("pelvis") + actor.global_basis*Vector3(.20,.035,.18)
			actor.reach_hand("l",hand,-actor.global_basis.z,actor.global_basis.x,.9,.75)
		show_stems(actor,carried,carrying)
		return
	elapsed += dt * float(game.walker.gait.action)
	var t := clampf(elapsed/duration,0.,1.)
	var base:Vector3 = target.position
	var forward:Vector3 = game.walker.global_basis.z.normalized()
	var sideways:Vector3 = game.walker.global_basis.x.normalized()
	var cutting := action == "cut-rice"
	if cutting:
		game.walker.turn_toward(base,dt)
		forward = game.walker.global_basis.z.normalized()
		sideways = game.walker.global_basis.x.normalized()
	var bend := smoothstep(.01,.36,t)*(1.-smoothstep(.7,.98,t))
	var reach := smoothstep(.04,.34,t)*(1.-smoothstep(.77,.98,t))
	var height:float = clampf(actor.body_scale.y,.80,1.20)
	var sweep := smoothstep(.34,.55,t)
	var left:Vector3
	var right:Vector3
	if cutting:
		left = base + Vector3.UP*(.48 + .23*smoothstep(.54,.76,t)) + sideways*.035
		right = base + Vector3.UP*(.26+.22*smoothstep(.59,.80,t)) - sideways*lerpf(.32,.105,sweep) - forward*lerpf(.05,.15,sweep)
	else:
		var wrap := clampf((t-.22)/.38,0.,1.)*TAU
		var lower := smoothstep(.58,.78,t)
		left = base + Vector3.UP*lerpf(.72,.34,lower)
		right = left + sideways*(.06+.08*cos(wrap)) + forward*.085*sin(wrap) - Vector3.UP*.12
	actor.pose_contacts({"lean":(.95 if cutting else .72)*bend,"squat":(.40 if cutting else .29)*height*bend,"hands":[
		{"side":"l","point":left,"normal":-forward,"direction":-sideways,"weight":reach,"curl":.82},
		{"side":"r","point":right,"normal":Vector3.UP,"direction":forward,"weight":reach,"curl":.9}]})
	sickle.visible = cutting
	if cutting:
		sickle.global_transform = Transform3D(game.walker.global_basis.rotated(Vector3.UP,lerpf(-.35,.23,sweep))*Basis(Vector3.RIGHT,.32),actor.world_point("middle_02_r"))
	if not contacted and t >= (.55 if cutting else .78):
		contacted = true
		var ok:bool = field.cut_handful(target) if cutting else field.tie_sheaf(base)
		carried = field.handful_count()
		if ok:
			game.tell(("Holding %d/%d handfuls" % [carried,field.SHEAF_SIZE]) if cutting else "Sheaf tied and laid down",3)
		else:
			game.tell("No ripe stems here" if cutting else "No loose rice to tie",2)
	show_stems(actor,carried,true,t if not cutting else 0.)
	if t >= 1.:
		action = ""
		sickle.hide()
		game.walker.lock(false)

func show_stems(actor,count:int,on_foot:bool,tie_progress:float=0.) -> void:
	stems.visible = on_foot and count > 0
	binding.visible = tie_progress>.34 and stems.visible
	if stems.visible:
		var tilt:Basis = actor.global_basis.orthonormalized()*Basis(Vector3.RIGHT,.51+.79*smoothstep(.48,.78,tie_progress))
		var width := .64+count*.16
		stems.global_transform = Transform3D(tilt.scaled_local(Vector3(width,.78,width)),actor.world_point("middle_02_l")-tilt.y*.24)
