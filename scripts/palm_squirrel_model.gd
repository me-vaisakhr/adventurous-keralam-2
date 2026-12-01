extends Node3D

# Metres, nose toward -Z. Each cross-section is [z, centre y, half-width, half-height].
const COAT = preload("res://scripts/palm_squirrel_coat.gdshader")
const BACK := Color("#73614c")
const SIDE := Color("#a18a6a")
const CREAM := Color("#ecdcba")
const DARK := Color("#514537")
static var meshes := {}
static var coat_material: ShaderMaterial
var torso := Node3D.new()
var head := Node3D.new()
var tail := Node3D.new()
var legs: Array[Node3D] = []

func surface(parent: Node3D, label: String, mesh: Mesh, material: Material = null) -> MeshInstance3D:
	var part := MeshInstance3D.new()
	part.name = label
	part.mesh = mesh
	part.material_override = material
	part.visibility_range_end = 37.0
	parent.add_child(part)
	return part

static func pigment(color: Color) -> Color:
	return color.srgb_to_linear()

static func section_color(style: String, angle: float, z: float) -> Color:
	var a := absf(wrapf(angle, -PI, PI))
	if style == "back":
		var base := BACK.lerp(SIDE, smoothstep(.85,1.75,a)).lerp(CREAM,smoothstep(1.95,2.65,a))
		# Three pale dorsal bands fade together into the nape and rump.
		var fade := smoothstep(-.052,-.025,z)*(1.-smoothstep(.056,.097,z))
		var d := minf(a,absf(a-.92))
		base = base.lerp(DARK, (1.-smoothstep(.19,.42,d))*fade)
		return base.lerp(CREAM, (1.-smoothstep(.13,.22,d))*fade)
	return BACK.lerp(SIDE,smoothstep(.32,1.43,a)).lerp(CREAM,smoothstep(1.84,2.48,a))

static func pelt(style: String, sections: Array) -> ArrayMesh:
	if meshes.has(style): return meshes[style]
	var build := SurfaceTool.new()
	build.begin(Mesh.PRIMITIVE_TRIANGLES)
	var sides := 80
	for row in sections.size():
		var ring: Array = sections[row]
		for i in sides:
			var a := TAU*i/sides
			build.set_color(pigment(section_color(style,a,ring[0])))
			build.add_vertex(Vector3(sin(a)*ring[2],ring[1]+cos(a)*ring[3],ring[0]))
	for j in sections.size()-1:
		for i in sides:
			var p := j*sides+i
			var q := j*sides+(i+1)%sides
			for index in [p,q,p+sides,q,q+sides,p+sides]: build.add_index(index)
	build.generate_normals()
	meshes[style] = build.commit()
	return meshes[style]

func oval(parent: Node3D, label: String, at: Vector3, radius: Vector3, colour: Color, tilt := 0.) -> MeshInstance3D:
	if not meshes.has(colour):
		var mesh := SphereMesh.new()
		mesh.radial_segments = 14
		mesh.rings = 8
		mesh.radius = 1.0
		mesh.height = 2.0
		var material := StandardMaterial3D.new()
		material.albedo_color = colour
		material.roughness = .25 if colour==Color("#211d19") else .9
		mesh.material = material
		meshes[colour] = mesh
	var part := surface(parent,label,meshes[colour])
	part.position = at
	part.scale = radius
	part.rotation.x = tilt
	return part

# Overlapping tapered locks follow the axis of the plume. Individual pale
# guard hairs extend beyond the warmer undercoat along its outer contour.
static func brush() -> ArrayMesh:
	if meshes.has("brush"): return meshes.brush
	var build := SurfaceTool.new()
	build.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rng := RandomNumberGenerator.new()
	rng.seed = 937041
	# A solid tapered undercoat keeps the tail full between the outer hairs.
	var rings := 28
	var sides := 32
	for j in rings:
		for i in sides:
			for corner in [[j,i],[j,i+1],[j+1,i],[j,i+1],[j+1,i+1],[j+1,i]]:
				var t := float(corner[0])/rings
				var a := TAU*float(corner[1])/sides
				var tangent := (tail_point(t+.001)-tail_point(t)).normalized()
				var radial := Vector3.RIGHT*cos(a)+tangent.cross(Vector3.RIGHT)*sin(a)
				var radius := (.007*(1.-t)+.021*pow(maxf(0.,sin(PI*t)),.64))
				build.set_color(pigment(BACK.lerp(SIDE, .3+.24*sin(17.*a+8.*t))))
				build.set_normal(radial)
				build.add_vertex(tail_point(t)+radial*radius)
	for j in 1700:
		var t := rng.randf()
		var a := rng.randf_range(0.,TAU)
		var p := tail_point(t)
		var tangent := (tail_point(t+.003)-p).normalized()
		var radial := Vector3.RIGHT*cos(a)+tangent.cross(Vector3.RIGHT)*sin(a)
		var across := tangent.cross(radial)
		var fullness := .007*(1.-t)+.021*pow(maxf(0.,sin(PI*t)),.64)
		var root := p + radial*fullness*rng.randf_range(.82,1.02)
		var width := rng.randf_range(.00045,.00115)
		var tip := root + tangent*rng.randf_range(.013,.029)*(1.-t*.78)+radial*fullness*rng.randf_range(.18,.51)
		var mid := root.lerp(tip,.58)
		var brown := BACK.lerp(DARK,rng.randf())
		var light := SIDE.lerp(CREAM,rng.randf())
		for v in [root-across*width,root+across*width,mid+across*width*.68,
				root-across*width,mid+across*width*.68,mid-across*width*.68,
				mid-across*width*.68,mid+across*width*.68,tip]:
			build.set_color(pigment(light if v==tip else brown))
			build.set_normal(radial)
			build.add_vertex(v)
	meshes.brush = build.commit()
	return meshes.brush

static func tail_point(t: float) -> Vector3:
	return Vector3(.005*sin(PI*t),.169*t-.012*sin(TAU*t),.087*sin(PI*t)+.013*t)

# The haunch, hock and foot are a continuous pelt. Angled cross-sections
# follow the wrist into the paw without a seam or gap at the ground contact.
static func limb(rear: bool) -> ArrayMesh:
	var key := "hind_leg" if rear else "foreleg"
	if meshes.has(key): return meshes[key]
	# [y, z, transverse radius, sagittal radius] from shoulder to toes.
	var rings := [
		[.024,-.003,.004,.005],[.013,-.002,.012,.016],[-.003,-.001,.015,.022],
		[-.014,-.005,.012,.015],[-.025,-.005,.008,.010],[-.038,.005,.006,.007],
		[-.046,.007,.005,.006],[-.048,-.002,.006,.004],[-.049,-.015,.007,.003],
		[-.049,-.026,.005,.002]] if rear else [
		[.018,-.002,.004,.006],[.009,-.002,.009,.011],[-.005,.001,.009,.010],
		[-.016,.006,.006,.007],[-.028,.001,.004,.005],[-.036,-.004,.004,.004],
		[-.039,-.009,.005,.003],[-.039,-.017,.006,.002],[-.039,-.020,.004,.002]]
	var build := SurfaceTool.new()
	build.begin(Mesh.PRIMITIVE_TRIANGLES)
	var sides:=18
	for j in rings.size():
		var ring:Array = rings[j]
		var prev:Array = rings[maxi(j-1,0)]
		var after:Array = rings[mini(j+1,rings.size()-1)]
		var along := Vector3(0,after[0]-prev[0],after[1]-prev[1]).normalized()
		var cross_axis := along.cross(Vector3.RIGHT)
		for i in sides:
			var a := TAU*i/sides
			var outward := Vector3.RIGHT*cos(a)+cross_axis*sin(a)
			build.set_normal(outward)
			build.set_color(pigment(SIDE.lerp(BACK, .25*(1.+sin(a))*(1.-float(j)/rings.size()))))
			build.add_vertex(Vector3(0,ring[0],ring[1])+Vector3.RIGHT*cos(a)*ring[2]+cross_axis*sin(a)*ring[3])
	for j in rings.size()-1:
		for i in sides:
			var a:=j*sides+i
			var b:=j*sides+(i+1)%sides
			for idx in [a,a+sides,b,b,a+sides,b+sides]: build.add_index(idx)
	meshes[key]=build.commit()
	return meshes[key]

static func whiskers() -> ArrayMesh:
	if meshes.has("whiskers"): return meshes.whiskers
	var build := SurfaceTool.new()
	build.begin(Mesh.PRIMITIVE_TRIANGLES)
	for side: float in [-1.,1.]:
		for i in 5:
			var start := Vector3(side*(.011+.0007*i),-.007+i*.0015,-.054+i*.0008)
			var end := start+Vector3(side*(.024+.004*sin(i)),.0015*(i-2),.005*(i-1))
			var mid := start.lerp(end,.52)+Vector3.UP*.0017
			for v in [start-Vector3.UP*.00027,start+Vector3.UP*.00027,mid+Vector3.UP*.00016,
					start-Vector3.UP*.00027,mid+Vector3.UP*.00016,mid-Vector3.UP*.00016,
					mid-Vector3.UP*.00016,mid+Vector3.UP*.00016,end]:
				build.set_color(pigment(Color("#746253")))
				build.set_normal(Vector3.FORWARD)
				build.add_vertex(v)
	meshes.whiskers=build.commit()
	return meshes.whiskers

func configure() -> void:
	if not coat_material:
		coat_material = ShaderMaterial.new()
		coat_material.shader = COAT
	add_child(torso)
	torso.name = "Body"
	torso.scale.y = .88
	surface(torso,"StripedPelt",pelt("back",[
		[-.06,.062,.001,.001],[-.054,.065,.019,.022],[-.039,.066,.028,.032],
		[-.02,.062,.032,.038],[.004,.061,.034,.042],[.028,.061,.038,.046],
		[.052,.058,.039,.044],[.068,.056,.035,.038],[.085,.057,.026,.027],[.097,.059,.001,.001]]),coat_material)
	torso.add_child(head)
	head.name = "Head"
	head.position = Vector3(0,.067,-.042)
	surface(head,"Face",pelt("head",[
		[-.065,-.006,.001,.001],[-.061,-.005,.009,.007],[-.05,-.002,.015,.013],
		[-.039,.004,.022,.021],[-.025,.007,.026,.025],[-.008,.006,.024,.025],[.008,.002,.013,.017],[.017,0,.001,.001]]),coat_material)
	oval(head,"Nose",Vector3(0,-.005,-.063),Vector3(.005,.0033,.003),Color("#493c35"))
	surface(head,"Whiskers",whiskers(),coat_material)
	for side:float in [-1.,1.]:
		var ear := oval(head,"Pinna",Vector3(side*.017,.032,-.009),Vector3(.007,.012,.0055),SIDE,-.27)
		ear.rotation.z = -side*.20
		oval(head,"InnerEar",Vector3(side*.018,.034,-.0135),Vector3(.0045,.007,.0025),Color("#856859"),-.25)
		oval(head,"EyeRing",Vector3(side*.0215,.013,-.037),Vector3(.0036,.0058,.0068),Color("#af9573"))
		oval(head,"Eye",Vector3(side*.024,.0135,-.037),Vector3(.0032,.0050,.0058),Color("#211d19"))
		oval(head,"Catchlight",Vector3(side*.027,.0153,-.039),Vector3(.00065,.00065,.00065),Color("#f4eee2"))
		for rear:bool in [false,true]:
			var leg := Node3D.new()
			leg.position = Vector3(side*(.021 if not rear else .026),.042 if not rear else .052,.054 if rear else -.028)
			torso.add_child(leg)
			legs.append(leg)
			surface(leg,"HindLeg" if rear else "Foreleg",limb(rear),coat_material)
			var foot := Vector3(0,-leg.position.y+.003,-.024 if rear else -.016)
			for toe in 4:
				oval(leg,"Toe",foot+Vector3((toe-1.5)*.003,0,-.004),Vector3(.0014,.0015,.005),Color("#aa917b"))
	torso.add_child(tail)
	tail.name = "Brush"
	tail.position = Vector3(0,.063,.079)
	surface(tail,"GuardHairs",brush(),coat_material)

func pose(phase: float, running: bool, feeding: bool, alert: bool) -> void:
	var stride := sin(phase)
	torso.position.y = .010*absf(stride) if running else 0.
	torso.rotation.x = .11*stride if running else .10 if alert else 0.
	head.rotation.x = .15*stride if running else -.25-.18*sin(phase*1.8) if feeding else .18
	head.rotation.y = .17*sin(phase*.68) if not running else 0.
	tail.rotation.x = .77+.19*stride if running else .02+.11*sin(phase*1.7)
	tail.rotation.z = .10*sin(phase*.76)
	for i in legs.size():
		legs[i].rotation.x = sin(phase+(PI if i%2 else 0.)+(.42 if i>1 else 0.))*.73 if running else 0.
