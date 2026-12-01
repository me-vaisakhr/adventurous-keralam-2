extends SceneTree
const World=preload("res://scripts/test_world.gd")
const Herd=preload("res://adventure/estate_herd.gd")
class Stage extends Node3D:
	var jeep:=Node3D.new()
	var walker:Node3D
	var policy:=preload("res://adventure/control_state.gd").new()
class Source extends Node3D:
	var collision_obstacles:Array=[]
	var animal_solids:Array=[]
	signal gate_collisions_changed
	func register_proxy(proxy:Dictionary,producer:String,part:String)->void:
		proxy.owner=producer
		proxy.obstacleId=producer+"/"+part
		collision_obstacles.append(proxy)
	func box(size:Vector3,at:Vector3,mat:Material,producer:String)->MeshInstance3D:
		var shape:=BoxMesh.new()
		shape.size=size
		var mesh:=MeshInstance3D.new()
		mesh.mesh=shape
		mesh.material_override=mat
		add_child(mesh)
		mesh.position=at
		register_proxy({"box":{"minX":at.x-size.x/2,"maxX":at.x+size.x/2,"minZ":at.z-size.z/2,"maxZ":at.z+size.z/2},"minY":at.y-size.y/2,"maxY":at.y+size.y/2},producer,str(collision_obstacles.size()))
		return mesh
	var life=preload("res://scripts/village_life.gd").new()
	func height_at(x:float,z:float)->float:return World.height_at(x,z)
var failures:=0
func check(value:bool,message:String)->void:
	if not value:
		failures+=1
		push_error(message)
func _initialize()->void:call_deferred("verify")

func verify()->void:
	World.Chunks.enabled=true
	var stage:=Stage.new()
	root.add_child(stage)
	stage.add_child(stage.jeep)
	stage.jeep.visible=false
	var source:=Source.new()
	stage.add_child(source)
	var host=preload("res://adventure/world_extension.gd").new()
	host._source=source
	host._palette.wood=StandardMaterial3D.new()
	host._palette.laterite=StandardMaterial3D.new()
	stage.add_child(host)
	var yard:=preload("res://adventure/estate_courtyard.gd").new()
	host.add_child(yard)
	yard.setup(host)
	check(yard.has_node("LooseTeaCrate"),"depot loading stand initialized")
	var nav=yard.herd
	nav.set_physics_process(false)
	await physics_frame
	await physics_frame
	nav.auto_patrol=false
	for id in ["dog","ox"]:
		var member:Dictionary=nav.flock[0 if id=="dog" else 1]
		var other:Dictionary=nav.flock[1 if id=="dog" else 0]
		var lane:=31.15 if id=="dog" else 32.8
		other.body.position=nav.point(44,389)
		other.destination=other.body.position
		for sign_value in [-1.,1.]:
			var source_z:=361.8 if sign_value>0 else 380.
			var target_z:=380. if sign_value>0 else 361.8
			member.body.position=nav.point(lane,source_z)
			member.destination=nav.point(lane,target_z)
			member.repath=0.
			nav.set_open(true)
			await physics_frame
			await physics_frame
			check(nav.path(id,member.body.position,member.destination).size()>=2,id+" open connected route")
			nav.set_section("shoulder",false)
			await physics_frame
			await physics_frame
			check(nav.path(id,member.body.position,member.destination).is_empty(),id+" unloaded shoulder breaks route")
			nav.set_section("shoulder",true)
			await physics_frame
			await physics_frame
			for tick in 135:nav._physics_process(1./60.)
			var message:=yard.operate(Vector3(32,13.6,370.3))
			check(message=="Closing depot gate.",message)
			await create_timer(.70).timeout
			check(not nav.open and is_equal_approx(yard.leaves[0].rotation.y,0.),"native leaf closes")
			check(source.life.home_changes["estate-depot"].gate_open==false,"closed state saved")
			await physics_frame
			await physics_frame
			var stopped:Vector3=member.body.position
			for tick in 100:nav._physics_process(1./60.)
			check(member.body.position.distance_to(stopped)<.001,id+" waits after gate closes")
			check(yard.operate(Vector3(32,13.6,370.3))=="Opening depot gate.","native leaf starts opening")
			await create_timer(.70).timeout
			check(nav.open and absf(yard.leaves[0].rotation.y)>1.5,"native leaf opens and link reactivates")
			stage.jeep.position=nav.point(32,372)
			stage.jeep.rotation.y=PI/2
			stage.jeep.visible=true
			for tick in 1000:nav._physics_process(1./60.)
			check((member.body.position.z-372)*sign_value<0,id+" waits with jeep across exit")
			stage.jeep.visible=false
			stage.jeep.position=Vector3.ZERO
			for tick in 2100:nav._physics_process(1./60.)
			check(member.body.position.distance_to(member.destination)<.3,id+" reaches destination after jeep moves")
			print("ESTATE_NAV ",id," direction=",sign_value," end=",member.body.position," expected=",member.destination)
	# Both species cross with a moving walker and jeep near the shoulder.
	var handles:Array=[]
	for m in nav.flock:
		handles.append(m.body.get_instance_id())
		var lane:=31.15 if m.id=="dog" else 32.8
		m.body.position=nav.point(lane,361.8 if m.id=="dog" else 380.)
		m.destination=nav.point(lane,380. if m.id=="dog" else 361.8)
		m.repath=0.
	stage.walker=Node3D.new()
	stage.add_child(stage.walker)
	stage.jeep.visible=true
	var worst_wall:=INF
	var worst_pair:=INF
	var worst_walker:=INF
	var timings:Array[int]=[]
	for tick in 2700:
		stage.walker.position=nav.point(28.+minf(tick/60.,8.),367.)
		stage.jeep.position=nav.point(23.+minf(tick/60.*1.6,22.),369.)
		var start:=Time.get_ticks_usec()
		nav._physics_process(1./60.)
		timings.append(Time.get_ticks_usec()-start)
		for m in nav.flock:
			var p:=Herd.Steering.planar(m.body.position)
			for proxy in source.collision_obstacles:
				worst_wall=minf(worst_wall,Herd.Steering.obstacle_distance(p,proxy)-float(m.radius))
			worst_walker=minf(worst_walker,p.distance_to(Herd.Steering.planar(stage.walker.position))-.32-float(m.radius))
		worst_pair=minf(worst_pair,Herd.Steering.planar(nav.flock[0].body.position).distance_to(Herd.Steering.planar(nav.flock[1].body.position))-1.29)
	for i in nav.flock.size():
		check(handles[i]==nav.flock[i].body.get_instance_id(),"actor identity across region boundary")
		check(nav.flock[i].body.position.distance_to(nav.flock[i].destination)<.30,"moving-agent route completes")
	check(worst_wall>=-.002 and worst_pair>=-.002 and worst_walker>=-.002,"moving-agent sweep clearance")
	timings.sort()
	print("ESTATE_AVOID min_wall_m=",worst_wall," min_pair_m=",worst_pair," min_walker_m=",worst_walker," p95_two_animals_us=",timings[2564])
	print("ESTATE_NAV queries=",nav.queries," max_query_us=",nav.max_query_us," failures=",failures)
	quit(int(failures>0))
