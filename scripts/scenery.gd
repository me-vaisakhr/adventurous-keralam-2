extends Node3D
const TestWorld=preload('res://scripts/test_world.gd')
var route_materials:Array[ShaderMaterial]=[]

var rng := RandomNumberGenerator.new()
var collision_obstacles:Array[Dictionary]=[]
var proxy_counts:Dictionary={}

func register_proxy(proxy:Dictionary, producer:String, part:String="") -> void:
	if part.is_empty():
		var ordinal:int=proxy_counts.get(producer,0)
		proxy_counts[producer]=ordinal+1
		part=str(ordinal)
	proxy.owner=producer
	proxy.obstacleId=producer+"/"+part
	collision_obstacles.append(proxy)

var rain_intensity:float=-1.
var wet := false
var sunlight: DirectionalLight3D
var world_environment: WorldEnvironment
var road_material: ShaderMaterial
var rain: GPUParticles3D
var contact_materials:Array[ShaderMaterial]=[]
var plants: Dictionary = {}
var vegetation_nodes:Array[MeshInstance3D]=[]

func limewash(color:Color)->ShaderMaterial:
	var coat:=ShaderMaterial.new()
	coat.shader=preload("res://scripts/limewash.gdshader")
	coat.set_shader_parameter("lime",color)
	return coat

func material(color: Color, rough: float = 0.85, metal: float = 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = rough
	m.metallic = metal
	return m

func mesh_node(mesh: Mesh, m: Material, at: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var n := MeshInstance3D.new()
	n.mesh = mesh
	n.material_override = m
	n.position = at
	add_child(n)
	return n

func box(size: Vector3, at: Vector3, m: Material, producer:String="scenery/props") -> MeshInstance3D:
	var mesh := BoxMesh.new()
	mesh.size = size
	var ground := height_at(at.x,at.z)
	if at.y-size.y/2-ground<2.2 and at.y+size.y/2-ground>.2 and size.x<25 and size.z<25:
		register_proxy({'kind':'wall','box':{'minX':at.x-size.x/2,'maxX':at.x+size.x/2,'minZ':at.z-size.z/2,'maxZ':at.z+size.z/2},'minY':at.y-size.y/2,'maxY':at.y+size.y/2},producer)
	return mesh_node(mesh,m,at)

# Construct the walls around an actual opening. Coordinates are relative to the floor centre.
func building_shell(floor_at:Vector3,width:float,depth:float,height:float,face:float,door_x:float,wall:Material,wood:Material)->void:
	var front:=floor_at+Vector3(0,0,face*depth*.5)
	for side in [-1.,1.]:
		box(Vector3(.18,height,depth),floor_at+Vector3(side*width*.5,height*.5,0),wall)
		var edge:float=side*width*.5
		var jamb:float=door_x+side*.72
		box(Vector3(absf(edge-jamb),height,.18),front+Vector3((edge+jamb)*.5,height*.5,0),wall)
	box(Vector3(width,height,.18),floor_at+Vector3(0,height*.5,-face*depth*.5),wall)
	box(Vector3(1.44,height-2.12,.18),front+Vector3(door_x,(height+2.12)*.5,0),wall)
	box(Vector3(.08,2.06,1.34),front+Vector3(door_x-.67,1.03,-face*.71),wood)

func entry_ramp(landing:Vector3,face:float,mat:Material)->void:
	var end:=landing+Vector3(0,0,face*1.65)
	end.y=height_at(end.x,end.z)-.06
	var axis:=end-landing
	var shape:=BoxShape3D.new()
	shape.size=Vector3(1.56,.10,axis.length())
	var mesh:=BoxMesh.new()
	mesh.size=shape.size
	var slab:=mesh_node(mesh,mat,(landing+end)*.5)
	slab.rotation.x=-atan2(axis.y*face,absf(axis.z))
	slab.position-=slab.basis.y*.05
	var body:=StaticBody3D.new()
	var collider:=CollisionShape3D.new()
	collider.shape=shape
	slab.add_child(body)
	body.add_child(collider)

func cylinder(a: Vector3,b: Vector3,radius: float,m: Material, producer:String="scenery/props") -> MeshInstance3D:
	var mesh := CylinderMesh.new()
	mesh.top_radius = radius*0.86
	mesh.bottom_radius = radius
	mesh.height = 1
	mesh.radial_segments = 12
	var n := mesh_node(mesh,m,(a+b)*0.5)
	n.basis = Basis(Quaternion(Vector3.UP,(b-a).normalized()))
	n.scale.y = a.distance_to(b)
	var ground := height_at(a.x,a.z)
	if radius>=.04 and minf(a.y,b.y)-ground<2.2 and maxf(a.y,b.y)-ground>.2:
		register_proxy({'kind':'tree','x':a.x,'z':a.z,'radius':radius,'minY':minf(a.y,b.y)-radius,'maxY':maxf(a.y,b.y)+radius},producer)
	return n

func instances(mesh: Mesh,m: Material,transforms: Array[Transform3D],colors: Array[Color] = []) -> MultiMeshInstance3D:
	var n := MultiMeshInstance3D.new()
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = not colors.is_empty()
	mm.mesh = mesh
	mm.instance_count = transforms.size()
	for i in range(transforms.size()):
		mm.set_instance_transform(i,transforms[i])
		if not colors.is_empty(): mm.set_instance_color(i,colors[i])
	n.multimesh = mm
	n.material_override = m
	add_child(n)
	return n

func ground_patches(mesh:Mesh,mat:Material,poses:Array[Transform3D],colours:Array[Color]=[],view_distance:float=50.)->void:
	var patches:Dictionary={}
	for i in poses.size():
		var at:=poses[i].origin
		var cell:=Vector2i(floori(at.x/16.),floori(at.z/16.))
		if not patches.has(cell):patches[cell]={"poses":[],"colours":[]}
		var pose:=poses[i]
		pose.origin-=Vector3(cell.x*16+8,0,cell.y*16+8)
		patches[cell].poses.append(pose)
		if not colours.is_empty():patches[cell].colours.append(colours[i])
	for cell in patches:
		var transforms:Array[Transform3D]=[]
		var colors:Array[Color]=[]
		transforms.assign(patches[cell].poses)
		colors.assign(patches[cell].colours)
		var patch:=instances(mesh,mat,transforms,colors)
		patch.position=Vector3(cell.x*16+8,0,cell.y*16+8)
		patch.visibility_range_end=view_distance
		patch.visibility_range_end_margin=4.
		patch.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

func leaf_mesh(length: float = 0.3, width: float = 0.13) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(4):
		var t0 := i/4.0
		var t1 := (i+1)/4.0
		var w0 := sin(t0*PI)*width/2
		var w1 := sin(t1*PI)*width/2
		var a := Vector3(-w0,sin(t0*PI)*0.025,t0*length)
		var b := Vector3(w0,sin(t0*PI)*0.025,t0*length)
		var c := Vector3(-w1,sin(t1*PI)*0.025,t1*length)
		var d := Vector3(w1,sin(t1*PI)*0.025,t1*length)
		for p in [a,c,b,b,c,d]: st.add_vertex(p)
	st.generate_normals()
	return st.commit()

func height_at(x:float,z:float) -> float:
	return TestWorld.height_at(x,z)

var life := preload("res://scripts/village_life.gd").new()
var plant_materials: Array[ShaderMaterial]=[]
var life_timer:=0.
var save_timer:=0.
var life_restored:=false
var animal_solids:Array[CollisionShape3D]=[]
var persistent_life:=false
signal trunks_changed(indices:Array[int])
signal panel_broken(index:int)
signal gate_collisions_changed
var woody_plants:Array[Dictionary]=[]
var growth_month:=-1

func update_tree_ages() -> void:
	var month_index:=floori(life.days*12./365.)
	if month_index==growth_month:return
	growth_month=month_index
	var changed:Array[int]=[]
	for tree in woody_plants:
		if tree.node.has_meta("fallen"):continue
		var age:=fposmod(tree.initial_years+month_index/12.,tree.lifespan)/float(tree.lifespan)
		var size:=.10+.90*smoothstep(0.,.23,age)
		var placed:MeshInstance3D=tree.node
		placed.scale=Vector3.ONE*float(tree.factor)*size
		placed.set_instance_shader_parameter("maturity",age)
		var index:int=tree.obstacle
		if index<0:continue
		var proxy:Dictionary=collision_obstacles[index]
		proxy.radius=float(tree.radius)*size
		proxy.maxY=float(proxy.minY)+float(tree.height)*size
		changed.append(index)
	trunks_changed.emit(changed)


func vegetation_material(kind:int, plant_height:float) -> ShaderMaterial:
	var mat:=ShaderMaterial.new()
	mat.shader=preload("res://scripts/village_plant.gdshader")
	mat.set_shader_parameter("species",float(kind))
	mat.set_shader_parameter("height",plant_height)
	plant_materials.append(mat)
	if kind==5:contact_materials.append(mat)
	return mat

func plant_mesh(species: String) -> Mesh:
	if not plants.has(species):
		var model:Node=load("res://assets/village/%s.glb"%species).instantiate()
		var part:MeshInstance3D=model as MeshInstance3D
		if not part:part=model.find_children("*","MeshInstance3D",true,false)[0]
		var mesh:ArrayMesh=part.mesh.duplicate()
		var kinds={"mango-tree":1,"jackfruit-tree":2,"plantain-fruiting":3,"chembarathi":4,"ground-cover":5}
		mesh.surface_set_material(0,vegetation_material(kinds.get(species,0),mesh.get_aabb().size.y))
		if species.begins_with("coconut"):
			preload("res://scripts/plant_contacts.gd").add_nuts(mesh)
		plants[species]=mesh
		model.free()
	return plants[species]

func update_landscape() -> void:
	update_tree_ages()
	for mat in plant_materials:
		mat.set_shader_parameter("days",life.days)
		mat.set_shader_parameter("moisture",life.moisture)
	if life.dirty:
		life.use_tex.update(life.use_map)
		life.dirty=false
	for i in route_materials.size():
		route_materials[i].set_shader_parameter("wheel_use",life.use_tex)
		route_materials[i].set_shader_parameter("moisture",life.moisture)
		route_materials[i].set_shader_parameter("wear",life.wear[["tar","laterite","mud"].find(TestWorld.config().roads[i].surface)])
	road_material.set_shader_parameter("moisture",life.moisture)

func start_landscape(save_enabled:bool) -> void:
	persistent_life=save_enabled
	if persistent_life and not life_restored:life.restore()
	update_landscape()

func _process(dt:float) -> void:
	life.advance(dt,wet)
	life_timer+=dt
	save_timer+=dt
	if life_timer>.35:
		life_timer=0.
		update_landscape()
	if persistent_life and save_timer>=30.:
		save_timer=0.
		life.store()

func _exit_tree() -> void:
	if persistent_life:life.store()

func plant(species: String, at: Vector3, height: float, radius: float) -> MeshInstance3D:
	# Keep the trunk and its collision proxy together on solid ground outside the lane.
	var margin:=radius+1.2
	var canopy:=maxf(.85,height*.35)
	if not TestWorld.planting_space(at.x,at.z,canopy) or TestWorld.road_clearance(at.x,at.z)<margin:
		var origin:=at
		var found:=false
		for ring in range(1,22):
			for ray in 16:
				var angle:=ray*TAU/16.
				var p:=origin+Vector3(cos(angle),0.,sin(angle))*ring
				if TestWorld.planting_space(p.x,p.z,canopy) and TestWorld.road_clearance(p.x,p.z)>=margin and preload("res://scripts/water_depth.gd").at(p.x,p.z)<.01:
					at=p
					at.y=height_at(p.x,p.z)
					found=true
					break
			if found:break
	var mesh := plant_mesh(species)
	var bounds := mesh.get_aabb()
	var factor := height / bounds.size.y
	var placed := mesh_node(mesh,null,at-Vector3.UP*bounds.position.y*factor)
	placed.rotation.y = rng.randf()*TAU
	placed.scale = Vector3.ONE*factor
	if radius>0:
		register_proxy({'kind':'tree','x':at.x,'z':at.z,'radius':radius,'minY':at.y,'maxY':at.y+height},'plants/'+species)
	# Keep asymmetric palm trunks in their planted orientation across detail levels.
	if species.begins_with("coconut"):
		placed.lod_bias=.55
	if species in ["jackfruit-tree","mango-tree"]:
		var silhouette:=MeshInstance3D.new()
		silhouette.name="DistantCanopy"
		silhouette.mesh=distant_canopy(species,mesh)
		placed.add_child(silhouette)
		silhouette.position=bounds.get_center()
		silhouette.visibility_range_begin=34.
		silhouette.visibility_range_begin_margin=2.
		silhouette.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		placed.visibility_range_end=34.
		placed.visibility_range_end_margin=2.
	placed.set_meta("species",species)
	placed.set_meta("proxy",collision_obstacles.size()-1 if radius>0 else -1)
	vegetation_nodes.append(placed)
	if species!="plantain-fruiting":
		var lifespan:=68. if species.begins_with("coconut") else 16. if species=="chembarathi" else 58.
		var cohort:=fposmod(sin(at.x*17.31+at.z*5.17)*438.35,1.)
		woody_plants.append({"node":placed,"height":height,"factor":factor,"radius":radius,
			"obstacle":collision_obstacles.size()-1 if radius>0. else -1,
			"lifespan":lifespan,"initial_years":lifespan*cohort})
		growth_month=-1
	return placed

func make_tree(at: Vector3,height: float) -> void:
	var species := "chembarathi" if height<2. else ("mango-tree" if rng.randf()<.5 else "jackfruit-tree")
	plant(species,at,height,height*.029 if height>2. else 0.)

func make_palm(at: Vector3,height: float) -> MeshInstance3D:
	return plant("coconut-palm-curved" if rng.randf()<.6 else "coconut-palm-tall",at,height,.16)

func make_ground() -> void:
	road_material = ShaderMaterial.new()
	road_material.shader = preload("res://scripts/village_ground.gdshader")
	road_material.set_shader_parameter("soil_detail",preload("res://assets/village/soil-grain.png"))
	TestWorld.build(self)

func make_garden() -> void:
	var green:=ShaderMaterial.new()
	green.shader=preload("res://scripts/verge_grass.gdshader")
	contact_materials.append(green)
	var blades:=SurfaceTool.new()
	blades.begin(Mesh.PRIMITIVE_TRIANGLES)
	for j in 7:
		var yaw:=j*2.4
		var outward:=Vector3(cos(yaw),0,sin(yaw))
		var side:=outward.cross(Vector3.UP)*rng.randf_range(.006,.013)
		var root:=outward*rng.randf_range(.02,.07)
		var tall:=rng.randf_range(.12,.27)
		var middle:=root+Vector3.UP*tall*.56+outward*.035
		var point:=root+Vector3.UP*tall+outward*rng.randf_range(.05,.16)
		for v in [root-side,root+side,middle-side,middle-side,root+side,middle+side,middle-side,middle+side,point]:
			blades.add_vertex(v)
	blades.generate_normals()
	var grass_mesh:=blades.commit()
	var grass: Array[Transform3D] = []
	var colors: Array[Color] = []
	for i in range(80000):
		var x := rng.randf_range(-40,205)
		var z := rng.randf_range(-40,115)
		if x>-70 and x<-23 and z>3 and z<120:continue
		if x>-5.3 and x<17. and z>12.15 and z<26.85:continue
		if TestWorld.road_clearance(x,z)<.65 or (x>-3 and x<3 and absf(z)<3.2): continue
		if not TestWorld.planting_space(x,z,.42):continue
		var scale := rng.randf_range(.45,1.5)
		grass.append(Transform3D(Basis(Vector3.UP,rng.randf()*TAU).scaled(Vector3.ONE*scale),Vector3(x,height_at(x,z),z)))
		colors.append(Color(rng.randf_range(.7,1.2),rng.randf_range(.75,1.15),rng.randf_range(.65,.95)))
	# Upland ground cover ends at the channel, approach roads and station yards.
	var upland:=RandomNumberGenerator.new()
	upland.seed=1980211
	var yards:Array[Rect2]=[Rect2(-10,140,12,12),Rect2(-28,207,12,12),Rect2(8,199,16,17),Rect2(-42,226,29,8)]
	var bank=preload("res://scripts/water_depth.gd")
	var access:Dictionary=TestWorld.config().roads[3]
	for patch in 1450:
		var center:=Vector2(upland.randf_range(-69.,58.),upland.randf_range(119.,324.))
		for tuft in 15:
			var pos:=center+Vector2(upland.randfn(0.,1.15),upland.randfn(0.,1.15))
			if bank.at(pos.x,pos.y)>.005 or TestWorld.road_distance(pos.x,pos.y,access)<3.:continue
			var cleared:=false
			for yard in yards:
				if yard.has_point(pos):
					cleared=true
					break
			if cleared:continue
			var h:=upland.randf_range(.48,1.3)
			grass.append(Transform3D(Basis(Vector3.UP,upland.randf()*TAU).scaled(Vector3.ONE*h),Vector3(pos.x,height_at(pos.x,pos.y),pos.y)))
			colors.append(Color(upland.randf_range(.77,1.06),upland.randf_range(.67,.91),.73))
	ground_patches(grass_mesh,green,grass,colors)
	if TestWorld.Chunks.enabled:
		var estate_grass:Array[Transform3D]=[]
		var estate_colors:Array[Color]=[]
		for chunk in TestWorld.Chunks.all():
			if chunk.id=="north-valley":
				preload("res://scripts/estate_masks.gd").grass_placements(chunk,estate_grass,estate_colors)
		ground_patches(grass_mesh,green,estate_grass,estate_colors)
	preload("res://scripts/garden_flora.gd").plant_yards(self)
	# Broadleaf canopy includes true leaf shapes, not faceted spheres.
	for p in [Vector3(-12,0,-20),Vector3(5,0,-24),Vector3(19,0,-24),Vector3(-23,0,-8),Vector3(31,0,-17),Vector3(-18,0,17),Vector3(22,0,20),Vector3(48,0,18)]: make_tree(p,rng.randf_range(7,10))
	for i in range(12): make_tree(Vector3(-45+i*13,0,-38-rng.randf()*6),rng.randf_range(7,11))
	for bed in [Vector2(-17,-11),Vector2(-10,-22),Vector2(34,-15),Vector2(18,21)]:
		for offset in [Vector2.ZERO,Vector2(1.6,.8),Vector2(-1.3,1.1)]:
			var p:Vector2=bed+offset
			plant("plantain-fruiting",Vector3(p.x,height_at(p.x,p.y),p.y),rng.randf_range(2.4,3.7),.12)
	var cover: Array[Transform3D]=[]
	for i in range(0,grass.size(),24):
		var tuft:=grass[i]
		tuft.basis=Basis(Vector3.UP,rng.randf()*TAU).scaled(Vector3.ONE*rng.randf_range(.45,1.1))
		cover.append(tuft)
	ground_patches(plant_mesh("ground-cover"),null,cover)
	for p in [Vector3(-13,0,-9),Vector3(10,0,-15),Vector3(-15,0,10),Vector3(28,0,-20),Vector3(44,0,17)]: make_palm(p,rng.randf_range(8,11))
	# Back the playable fields with a broken canopy beyond the boundary.
	for species in ["coconut-palm-tall","mango-tree","jackfruit-tree"]:
		var belt: Array[Transform3D]=[]
		var mesh:=plant_mesh(species)
		for i in range(42):
			var edge:=rng.randi_range(0,3)
			var limits:Array=TestWorld.config().bounds
			var x:=rng.randf_range(limits[0],limits[1])
			var z:=rng.randf_range(limits[2],limits[3])
			var setback:=rng.randf_range(42.,58.)
			if edge==0:x=float(limits[0])-setback
			elif edge==1:x=float(limits[1])+setback
			elif edge==2:z=float(limits[2])-setback
			else:z=float(limits[3])+setback
			var factor:=rng.randf_range(7.,15.)/mesh.get_aabb().size.y
			belt.append(Transform3D(Basis(Vector3.UP,rng.randf()*TAU).scaled(Vector3.ONE*factor),Vector3(x,height_at(x,z),z)))
		var canopy:=distant_canopy(species,mesh)
		for i in belt.size():belt[i].origin+=belt[i].basis*mesh.get_aabb().get_center()
		var horizon:=instances(canopy,null,belt)
		horizon.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	# A fruit tree on the workshop verge offers a low bough visible from the lane.
	var roadside_mango := plant("mango-tree",Vector3(6,height_at(6,-7),-7),9.3,.24)
	roadside_mango.rotation.y = deg_to_rad(83.)
	preload("res://scripts/palm_squirrel_planting.gd").plant(self)

var canopies:Dictionary={}
func distant_canopy(species:String,mesh:Mesh)->QuadMesh:
	if canopies.has(species):return canopies[species]
	var canopy:=QuadMesh.new()
	var bounds:=mesh.get_aabb()
	canopy.size=Vector2.ONE*maxf(bounds.size.x,bounds.size.y)*1.04
	var mat:=StandardMaterial3D.new()
	var source:="coconut-palm-tall" if species.begins_with("coconut") else species
	mat.albedo_texture=load("res://assets/village/canopy-"+source+".png")
	mat.billboard_mode=BaseMaterial3D.BILLBOARD_FIXED_Y
	mat.billboard_keep_scale=true
	mat.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	mat.alpha_scissor_threshold=.23
	mat.shading_mode=BaseMaterial3D.SHADING_MODE_PER_PIXEL
	mat.roughness=1.
	canopy.material=mat
	canopies[species]=canopy
	return canopy

var homes:Dictionary={}
func make_home(index:int,at:Vector3)->void:
	var home=preload("res://scripts/kerala_home.gd").new()
	add_child(home)
	homes[index]=home
	home.build(self,index,at)

func rain_shelter(eave:Vector3,extent:Vector2)->void:
	var shelter:=GPUParticlesCollisionBox3D.new()
	shelter.cull_mask=1<<18
	shelter.size=Vector3(extent.x,3.5,extent.y)
	add_child(shelter)
	shelter.position=eave-Vector3.UP*1.7

func make_house()->void:
	make_home(5,Vector3(-5,0,-8.5))
	var wood:=material(Color("#453323"))
	# A wooden service bench, oil can and resting spare tools give the yard a purpose.
	box(Vector3(1.8,.12,.6),Vector3(-2.6,.8,-5),wood)
	for x in [-3.3,-1.9]: box(Vector3(.08,.74,.5),Vector3(x,.37,-5),wood)
	var can := CylinderMesh.new()
	can.top_radius = .09
	can.bottom_radius = .10
	can.height = .22
	mesh_node(can,material(Color('#63734e'),.5,.3),Vector3(-2.3,.97,-5))
	box(Vector3(.38,.04,.18),Vector3(-3.,.89,-5),material(Color('#5d625b'),.4,.8))

func _ready() -> void:
	rng.seed = 1980
	world_environment = WorldEnvironment.new()
	var env := Environment.new()
	var sky := Sky.new()
	var sky_mat := ShaderMaterial.new()
	sky_mat.shader = preload("res://scripts/village_sky.gdshader")
	sky.radiance_size=Sky.RADIANCE_SIZE_64
	sky.process_mode=Sky.PROCESS_MODE_INCREMENTAL
	sky.sky_material = sky_mat
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = .42
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.ssao_enabled = true
	env.ssao_radius = .65
	env.ssao_intensity = 1.5
	env.ssil_enabled = true
	env.ssil_intensity = .7
	env.ssr_enabled = true
	env.glow_enabled = false
	env.glow_intensity = .35
	env.fog_enabled = true
	env.fog_sky_affect = .14
	env.fog_light_color = Color('#c5c6b8')
	env.fog_density = .0022
	world_environment.environment = env
	add_child(world_environment)
	sunlight = DirectionalLight3D.new()
	sunlight.rotation_degrees = Vector3(-32,-37,0)
	sunlight.light_color = Color('#fff2df')
	sunlight.light_energy = 1.8
	sunlight.shadow_enabled = true
	sunlight.shadow_blur = 1.5
	sunlight.light_angular_distance = 1.2
	sunlight.shadow_normal_bias = 1.5
	sunlight.directional_shadow_max_distance = 100
	add_child(sunlight)
	make_ground()
	make_house()
	make_garden()
	make_rain()
	update_landscape()

func make_rain() -> void:
	rain = GPUParticles3D.new()
	rain.layers=1 | (1<<18)
	rain.amount = 1800
	rain.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	rain.local_coords = false
	rain.lifetime = .9
	rain.visibility_aabb = AABB(Vector3(-27,-24,-20),Vector3(54,28,40))
	var process := ParticleProcessMaterial.new()
	process.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	process.emission_box_extents = Vector3(22,1,16)
	process.direction = Vector3(.12,-1,.05)
	process.spread=3.
	process.collision_mode=ParticleProcessMaterial.COLLISION_HIDE_ON_CONTACT
	process.particle_flag_align_y=true
	process.initial_velocity_min = 17
	process.initial_velocity_max = 22
	process.gravity = Vector3(0,-8,0)
	process.scale_min = .7
	process.scale_max = 1.2
	rain.process_material = process
	var mesh := BoxMesh.new()
	mesh.size = Vector3(.005,.18,.005)
	var m := material(Color(.68,.78,.8,.5))
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mesh.material = m
	rain.draw_pass_1 = mesh
	rain.position.y = 15
	rain.emitting = false
	add_child(rain)

func set_wet(value: bool) -> void:
	if wet==value: return
	wet = value
	update_landscape()
	rain.emitting = wet
	sunlight.light_energy = .67 if wet else 1.8
	sunlight.light_color = Color("#e0e6e8") if wet else Color("#fff2df")
	sunlight.shadow_opacity = .55 if wet else 1.
	var env := world_environment.environment
	env.sky.sky_material.set_shader_parameter("storm",1. if wet else 0.)
	env.ambient_light_energy = .72 if wet else .42
	env.fog_light_color = Color("#929fa3") if wet else Color("#c5c6b8")
	env.fog_density = .009 if wet else .0022
