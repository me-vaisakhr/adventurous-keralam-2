extends RefCounted
## Shared branch, leaf and flower meshes for the planted edges of village yards.
const HIBISCUS := 0
const IXORA := 1
const CROTON := 2
const FERN := 3
const NAMES := ["Chembarathi", "Thechi", "Croton", "Fern"]
const GardenShader := preload("res://scripts/garden_flora.gdshader")
const Terrain := preload("res://scripts/test_world.gd")

var rand := RandomNumberGenerator.new()
var surface := SurfaceTool.new()
var kind := 0
var anchor := Vector3.ZERO
var organ := 0.
var tint := Color.WHITE

func vertex(p:Vector3, n:Vector3, uv:=Vector2.ZERO) -> void:
	surface.set_custom(0,Color(anchor.x,anchor.y,anchor.z,organ))
	surface.set_color(tint)
	surface.set_uv(uv)
	surface.set_normal(n)
	surface.add_vertex(p)

func stem(a:Vector3,b:Vector3,r0:float,r1:float) -> void:
	var dir := (b-a).normalized()
	var side := dir.cross(Vector3.FORWARD).normalized()
	for i in 5:
		var n := side.rotated(dir,i*TAU/5.)
		var m := side.rotated(dir,(i+1)*TAU/5.)
		vertex(a+n*r0,n); vertex(b+n*r1,n); vertex(a+m*r0,m)
		vertex(a+m*r0,m); vertex(b+n*r1,n); vertex(b+m*r1,m)

func blade(root:Vector3,along:Vector3,wide:float,bend:float) -> void:
	var lateral := along.cross(Vector3.UP).normalized()
	var normal := lateral.cross(along).normalized()
	var previous := PackedVector3Array()
	for row in 5:
		var t := row*.25
		var width := wide*pow(maxf(0.,sin(PI*t)),.76)
		var mid := root+along*t+Vector3.UP*(width*.22-bend*t*t)
		var points := PackedVector3Array([mid-lateral*width-Vector3.UP*width*.24,mid,mid+lateral*width-Vector3.UP*width*.24])
		if row>0:
			for col in 2:
				var x:=float(col)-1.
				vertex(previous[col],normal,Vector2(x,t-.25)); vertex(points[col],normal,Vector2(x,t)); vertex(previous[col+1],normal,Vector2(x+1.,t-.25))
				vertex(previous[col+1],normal,Vector2(x+1.,t-.25)); vertex(points[col],normal,Vector2(x,t)); vertex(points[col+1],normal,Vector2(x+1.,t))
		previous=points

func leaves(a:Vector3,b:Vector3,count:int) -> void:
	var yaw:=rand.randf()*TAU
	for i in count:
		var p:=a.lerp(b,(i+.5)/count)
		yaw+=PI+rand.randf_range(-.48,.48)
		var length:=rand.randf_range(.12,.20) if kind==CROTON else rand.randf_range(.087,.15)
		var outward:=Vector3(cos(yaw),rand.randf_range(-.16,.78),sin(yaw)).normalized()
		anchor=p
		organ=1.
		var palette:Array = ["#687537","#a56b37","#63713e","#9a593a","#455f37"] if kind==CROTON else ["#416637","#37603b","#537546","#3c633d"]
		tint=Color(palette[rand.randi()%palette.size()]).srgb_to_linear()
		blade(p,outward*length,length*(.22 if kind==IXORA else .33),length*rand.randf_range(.12,.41))

func bloom(p:Vector3) -> void:
	anchor=p
	organ=2.
	if kind==HIBISCUS:
		var yaw:=rand.randf()*TAU
		var facing:=Vector3(cos(yaw),.65,sin(yaw)).normalized()
		var side:=facing.cross(Vector3.UP).normalized()
		for i in 5:
			var ray:=side.rotated(facing,i*TAU/5.)
			tint=Color("#c92c39").srgb_to_linear()
			blade(p,ray*.058+facing*.031,.029,.005)
		tint=Color("#ce803b").srgb_to_linear()
		stem(p,p+facing*.077,.003,.0025)
		tint=Color("#e6a655").srgb_to_linear()
		stem(p+facing*.072,p+facing*.079,.006,.002)
	else:
		for i in 18:
			var t:=sqrt(float(i)/18.)
			var ray:=Vector3(cos(i*2.4),0,sin(i*2.4))
			var tip:=p+ray*.047*t+Vector3.UP*(.038-.021*t*t)
			tint=Color("#aa4337").srgb_to_linear()
			stem(p,tip,.0018,.0022)
			tint=Color("#db5536" if i%4 else "#e77147").srgb_to_linear()
			for j in 4:
				var lobe:=ray.rotated(Vector3.UP,j*PI*.5)
				var side:=lobe.cross(Vector3.UP)*.0048
				vertex(tip,Vector3.UP);vertex(tip+lobe*.013+side,Vector3.UP);vertex(tip+lobe*.014-side,Vector3.UP)

func branch(a:Vector3,b:Vector3,r:float) -> void:
	organ=0.; anchor=a
	tint=Color("#705b46").srgb_to_linear()
	stem(a,b,r,r*.58)

func shrub() -> void:
	for i in (7 if kind!=IXORA else 10):
		var angle:=i*2.4+rand.randf_range(-.32,.32)
		var ray:=Vector3(cos(angle),0,sin(angle))
		var base:=ray*rand.randf_range(.015,.06)
		var crown:=base+ray*rand.randf_range(.12,.34)+Vector3.UP*rand.randf_range(.33,.58)
		branch(base,crown,.018)
		for j in 4:
			var joint:=base.lerp(crown,.42+j*.18)
			var out:=ray.rotated(Vector3.UP,rand.randf_range(-1.3,1.3))
			var fork:=joint+out*rand.randf_range(.12,.27)+Vector3.UP*rand.randf_range(.11,.24)
			branch(joint,fork,.008)
			leaves(joint,fork,5)
			for k in 2:
				var start:=joint.lerp(fork,.73+k*.27)
				var shoot:=start+out.rotated(Vector3.UP,rand.randf_range(-1.4,1.4))*.13+Vector3.UP*rand.randf_range(.09,.22)
				branch(start,shoot,.004)
				leaves(start,shoot,8 if kind==CROTON else 7)
				if kind!=CROTON and rand.randf()<(.24 if kind==IXORA else .19):bloom(shoot)

func fern() -> void:
	for i in 11:
		var ray:=Vector3(cos(i*2.4),0,sin(i*2.4))
		var length:=rand.randf_range(.30,.62)
		var previous:=Vector3.ZERO
		for j in range(1,13):
			var t:=j/12.
			var p:=ray*length*t+Vector3.UP*length*(1.4*t-1.15*t*t)
			anchor=Vector3.ZERO;organ=3.+float(i)/16.
			tint=Color("#537448").srgb_to_linear()
			stem(previous,p,.003*(1.-t)+.0008,.0022*(1.-t)+.0007)
			for side in [-1.,1.]:
				var fin:Vector3=(ray*.38+ray.cross(Vector3.UP)*side).normalized()*length*(.025+.25*sin(t*PI))
				blade(p,fin,fin.length()*.13,.012)
			previous=p

func mesh_for(species:int,variant:int) -> ArrayMesh:
	kind=species
	rand.seed=1741+species*100+variant
	surface=SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	surface.set_custom_format(0,SurfaceTool.CUSTOM_RGBA_FLOAT)
	if species==FERN:fern()
	else:shrub()
	surface.index()
	return surface.commit()

static func plant_yards(scene) -> void:
	var generator:=new()
	var meshes:Dictionary={}
	var beds:Array=[[Vector2(-7.8,-5.1),Vector2(-1.,.06),HIBISCUS,3],[Vector2(-3.,-5.1),Vector2(1.,.07),CROTON,4],[Vector2(4.7,4.8),Vector2(1.,.12),IXORA,4],[Vector2(-12.,-6.3),Vector2(.2,-1.),FERN,9]]
	for house in Terrain.config().houses:
		var at:=Vector2(house[0],house[1])
		beds.append([at+Vector2(-2.7,3.5),Vector2(-.8,.35),IXORA,5])
		beds.append([at+Vector2(2.2,3.5),Vector2(.75,.42),CROTON,4])
		beds.append([at+Vector2(-4.,-1.3),Vector2(.04,1.),HIBISCUS,3])
		beds.append([at+Vector2(3.7,-2.4),Vector2(.05,.8),FERN,8])
	var placement:=RandomNumberGenerator.new()
	placement.seed=9503
	for bed in beds:
		var species:int=bed[2]
		for i in int(bed[3]):
			var p:Vector2=bed[0]+bed[1]*i*(.53 if species==FERN else .80)+Vector2(placement.randf_range(-.18,.18),placement.randf_range(-.19,.19))
			if not Terrain.planting_space(p.x,p.y,1.15) or Terrain.road_clearance(p.x,p.y)<1.:continue
			var key:=Vector2i(species,i%2)
			if not meshes.has(key):
				var mesh:=generator.mesh_for(species,i%2)
				var mat:=ShaderMaterial.new()
				mat.shader=GardenShader
				mat.set_shader_parameter("species",species)
				mesh.surface_set_material(0,mat)
				scene.plant_materials.append(mat)
				meshes[key]=mesh
			var node:MeshInstance3D=scene.mesh_node(meshes[key],null,Vector3(p.x,scene.height_at(p.x,p.y),p.y))
			node.name=NAMES[species]
			node.set_meta("species",NAMES[species])
			scene.vegetation_nodes.append(node)
			node.visibility_range_end=32. if species==FERN else 48.
			node.visibility_range_end_margin=8.
			node.rotation.y=placement.randf()*TAU
			var size:=placement.randf_range(.87,1.33)
			node.scale=Vector3.ONE*size
			if species!=FERN:
				var lifespan:float=[19.,24.,18.][species]
				scene.woody_plants.append({"node":node,"height":size,"factor":size,"radius":0.,"obstacle":-1,"lifespan":lifespan,"initial_years":placement.randf_range(.4,lifespan)})
	scene.growth_month=-1
