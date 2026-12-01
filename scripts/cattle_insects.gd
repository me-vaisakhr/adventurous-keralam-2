extends Node3D
## Nearby flies alight on a flank, then scatter in response to a tail stroke.
## Bees occasionally investigate and fly off again.
const Yard=preload("res://scripts/homestead_livestock.gd")
var groups:Array[Dictionary]=[]
var game
var rng:=RandomNumberGenerator.new()
var elapsed:=0.
var fly_mesh:ArrayMesh
var bee_mesh:ArrayMesh

func setup(village)->void:
	game=village
	rng.seed=hash([game.scenery.life.livestock_seed,"pasture insects"])
	fly_mesh=make_insect(false)
	bee_mesh=make_insect(true)
	for body in get_tree().get_nodes_in_group("village_animals"):
		var species:=String(body.name).to_lower()
		if species not in ["cow","ox","calf"]:continue
		var group:Dictionary={"host":body,"bounds":Yard.CONTACT_BOUNDS[species],"insects":[],"stroke":-1}
		var previous_side:=1.
		for i in 3:
			var insect:=MeshInstance3D.new()
			insect.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			insect.visible=false
			add_child(insect)
			var bug:Dictionary={"node":insect,"phase":rng.randf_range(0.,TAU),"side":previous_side,
				"bee":false,"age":0.,"duration":0.,"state":"away","start":Vector3.ZERO,"spot":Vector3.ZERO}
			previous_side*=-1.
			reset_visit(group,bug)
			bug.age=-rng.randf_range(0.,5.)
			group.insects.append(bug)
		groups.append(group)

func make_insect(bee:bool)->ArrayMesh:
	var tool:=SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var ink:=Color("#272523")
	var body:=Color("#9e702f") if bee else Color("#484d47")
	var size:=1.45 if bee else 1.
	add_part(tool,Vector3.ZERO,Vector3(.005,.003,.003)*size,body)
	add_part(tool,Vector3(-.0054,0,0)*size,Vector3(.006,.0033,.0031)*size,ink)
	add_part(tool,Vector3(.0055,.0007,0)*size,Vector3.ONE*.0029*size,ink)
	if bee:add_part(tool,Vector3(-.006,0,0)*size,Vector3(.0025,.0035,.0033)*size,body)
	for side in [-1.,1.]:
		add_part(tool,Vector3(-.003,.002,.0038*side)*size,Vector3(.0058,.0005,.0032)*size,Color("#b0bbad"))
	var mat:=StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo=true
	mat.roughness=.77
	tool.set_material(mat)
	return tool.commit()

func add_part(tool:SurfaceTool,center:Vector3,r:Vector3,color:Color)->void:
	var sphere:=SphereMesh.new()
	sphere.radius=1.
	sphere.height=2.
	sphere.radial_segments=8
	sphere.rings=3
	var arr:=sphere.get_mesh_arrays()
	for index in arr[Mesh.ARRAY_INDEX]:
		var vertex:Vector3=arr[Mesh.ARRAY_VERTEX][index]
		tool.set_color(color)
		tool.set_normal((vertex/r).normalized())
		tool.add_vertex(center+vertex*r)

func reset_visit(group:Dictionary,b:Dictionary)->void:
	var bounds:AABB=group.bounds
	b.age=0.
	b.duration=rng.randf_range(2.,4.2)
	b.state="approach"
	b.bee=rng.randf()<.075
	b.node.mesh=bee_mesh if b.bee else fly_mesh
	b.side=-1. if rng.randf()<.5 else 1.
	b.spot=Vector3(bounds.position.x+bounds.size.x*rng.randf_range(.22,.54),bounds.size.y*rng.randf_range(.52,.68),b.side*(bounds.size.z*.50+.009))
	b.start=b.spot+Vector3(rng.randf_range(-.8,.3),.28,b.side*rng.randf_range(.55,1.))
	b.node.position=group.host.to_global(b.start)

func tick_group(g:Dictionary,dt:float,active:bool)->void:
	var host:Node3D=g.host
	var stroke:int=host.get_meta("tail_swat_time",-1)
	var side:=0.
	for b:Dictionary in g.insects:
		var node:MeshInstance3D=b.node
		node.visible=active
		if not active:continue
		b.age+=dt
		var before:=node.position
		var t:=clampf(float(b.age)/b.duration,0.,1.)
		var wiggle:=Vector3(sin(elapsed*8.7+b.phase)*.045,sin(elapsed*6.3+b.phase)*.033,cos(elapsed*5.8+b.phase)*.028)
		match b.state:
			"approach":
				node.position=host.to_global(Vector3(b.start).lerp(b.spot,smoothstep(0.,1.,t))+wiggle*(1.-t))
				if t>=1.:
					b.state="hover"
					b.age=0.
					b.duration=rng.randf_range(.8,1.5) if b.bee else rng.randf_range(2.,5.)
			"hover":
				node.position=host.to_global(b.spot+(wiggle+Vector3(0,.04,b.side*.075) if b.bee else Vector3.ZERO))
				if stroke!=g.stroke or t>=1.:
					b.state="scatter"
					b.age=0.
					b.duration=rng.randf_range(.65,1.0)
					b.start=node.position
					b.escape=node.position+host.global_basis*Vector3(-.58,.4,b.side*.94)
				else:side=b.side
			"scatter":
				node.position=Vector3(b.start).lerp(b.escape,1.-pow(1.-t,2.))+wiggle*t
				if t>=1.:
					b.state="away"
					b.age=0.
					b.duration=rng.randf_range(4.,13.)
			"away":
				node.visible=false
				if t>=1.:reset_visit(g,b)
		var motion:=node.position-before
		if motion.length_squared()>.00000001:
			node.rotation=Vector3(0,-atan2(motion.z,motion.x),atan2(motion.y,Vector2(motion.x,motion.z).length()))
	host.set_meta("insect_side",side)
	g.stroke=stroke

func _physics_process(dt:float)->void:
	if not game or not game.adventure_ready or game.menu_open or game.adventure_hud.is_map_open():return
	elapsed+=dt
	var hour:float=game.weather.hour(game.scenery.life.days)
	var daylight:bool=hour>6. and hour<18.7 and game.weather.rain<.5
	var observer:Vector3=game.jeep.global_position if game.policy.is_seated() else game.walker.global_position
	for g in groups:
		tick_group(g,dt,daylight and g.host.global_position.distance_squared_to(observer)<484.)
