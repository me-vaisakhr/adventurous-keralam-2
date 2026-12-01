extends "res://scripts/homestead_livestock.gd"
## Species-specific Recast maps choose connected ground; the existing livestock
## steering takes each step and still sweeps for players, jeeps, animals and walls.
const Terrain=preload("res://scripts/test_world.gd")
const SECTIONS=["approach","shoulder","yard"]
var maps:Dictionary={}
var gate_links:Array[NavigationLink3D]=[]
var sections:Dictionary={}
var loaded:Dictionary={"approach":true,"shoulder":true,"yard":true}
var open:=true
var gate_revision:=0
var last_walker:=Vector2(INF,INF)
var queries:=0
var max_query_us:=0
var auto_patrol:=true

func setup(source:Node3D)->void:
	scenery=source
	rng.seed=4931
	appearance_rng.seed=2247
	for id in ["dog","ox"]:
		var map:=NavigationServer3D.map_create()
		NavigationServer3D.map_set_use_async_iterations(map,false)
		NavigationServer3D.map_set_cell_size(map,.125)
		NavigationServer3D.map_set_cell_height(map,.05)
		NavigationServer3D.map_set_link_connection_radius(map,1.6)
		NavigationServer3D.map_set_active(map,true)
		maps[id]=map
		for part in SECTIONS:
			var region:=NavigationRegion3D.new()
			region.name=id+"_"+part
			region.use_edge_connections=false
			region.navigation_mesh=load("res://assets/terrain/navigation/%s-%s.res"%[id,part])
			add_child(region)
			region.set_navigation_map(map)
			sections[region.name]=region
		var lane:=31.15 if id=="dog" else 32.8
		for z in [366.,372.]:
			var link:=NavigationLink3D.new()
			link.start_position=point(lane,z-1.15)
			link.end_position=point(lane,z+1.15)
			add_child(link)
			link.set_navigation_map(map)
			if z==372.:gate_links.append(link)
		NavigationServer3D.map_force_update(map)
		var start:=point(lane,361.8 if id=="dog" else 380.)
		animal(id,start,start)
		flock.back().destination=point(lane,380. if id=="dog" else 361.8)
		flock.back().repath=0.
		flock.back().rest_clock=0.

func point(x:float,z:float)->Vector3:return Vector3(x,Terrain.height_at(x,z),z)
func ground(at:Vector3)->float:return Terrain.height_at(at.x,at.z)

func _exit_tree()->void:
	# Child navigation regions and links exit the tree before their owning map.
	for map in maps.values():
		NavigationServer3D.free_rid(map)
	maps.clear()
	super._exit_tree()

func set_open(value:bool)->void:
	open=value
	for link in gate_links:link.enabled=value
	invalidate_routes()

func set_section(part:String,value:bool)->void:
	loaded[part]=value
	for id in maps:
		var region:NavigationRegion3D=sections[id+"_"+part]
		NavigationServer3D.region_set_map(region.get_rid(),maps[id] if value else RID())
	invalidate_routes()

func invalidate_routes()->void:
	gate_revision+=1
	for map in maps.values():NavigationServer3D.map_force_update(map)
	for member in flock:member.repath=0.

func path(id:String,start:Vector3,destination:Vector3)->PackedVector3Array:
	if not loaded.shoulder and minf(start.z,destination.z)<372. and maxf(start.z,destination.z)>366.:return PackedVector3Array()
	if not open and (start.z<372.)!=(destination.z<372.):return PackedVector3Array()
	var map:RID=maps[id]
	if not NavigationServer3D.map_get_iteration_id(map):return PackedVector3Array()
	var stamp:=Time.get_ticks_usec()
	var points:=NavigationServer3D.map_get_path(map,start,destination,true)
	max_query_us=maxi(max_query_us,Time.get_ticks_usec()-stamp)
	queries+=1
	if points.is_empty() or Steering.planar(points[-1]).distance_to(Steering.planar(destination))>.8:
		return PackedVector3Array()
	return points

func _physics_process(dt:float)->void:
	if not is_instance_valid(scenery):return
	var game=scenery.get_parent()
	var predicted:=Vector2(INF,INF)
	if game and "walker" in game and game.walker and game.policy.is_on_foot():
		var now:=Steering.planar(game.walker.global_position)
		predicted=now
		if last_walker.is_finite():
			predicted+=((now-last_walker)/maxf(dt,.001)*.55).limit_length(1.0)
		last_walker=now
	else:last_walker=Vector2(INF,INF)
	for m in flock:
		var body:Node3D=m.body
		if predicted.is_finite():m.walker_prediction=predicted
		else:m.erase("walker_prediction")
		m.player.advance(dt)
		if m.rest_clock>0.:
			m.rest_clock-=dt
			continue
		if Steering.planar(body.position).distance_to(Steering.planar(m.destination))<.18:
			pose(m,"stand")
			if auto_patrol:
				var lane:=31.15 if m.id=="dog" else 32.8
				m.destination=point(lane,361.8 if m.destination.z>372. else 380.)
				m.rest_clock=2.
			m.repath=0.
			continue
		m.repath-=dt
		if m.repath<=0.:
			m.repath=INF
			var route:=path(m.id,body.position,m.destination)
			if route.is_empty():m.repath=.45
			m.route_points=[]
			for waypoint in route:
				var p:=Steering.planar(waypoint)
				if p.distance_to(Steering.planar(body.position))>.14:m.route_points.append(p)
			m.target=m.destination
			m.route_goal=Steering.planar(m.target)
		if m.route_points.is_empty():
			m.walk_velocity=Vector2.ZERO
			pose(m,"stand")
			continue
		Steering.step(self,m,dt,1.45 if m.id=="dog" else .92)
		if m.stride_speed>.025:play_stride(m,m.stride_speed)
		else:pose(m,"stand")

func refresh_bank(bank)->void:
	# Recast consumes the identical native bank faces instead of the covered
	# original survey cells. Both species retain their own clearance settings.
	var faces:=PackedVector3Array()
	for x in range(25,39):
		for z in range(359,366):
			if bank.owns(x+.5,z+.5):continue
			for p in [Vector2i(x,z),Vector2i(x+1,z),Vector2i(x,z+1),Vector2i(x+1,z),Vector2i(x+1,z+1),Vector2i(x,z+1)]:
				faces.append(point(p.x,p.y))
	faces.append_array(bank.faces)
	var source:=NavigationMeshSourceGeometryData3D.new()
	source.add_faces(faces,Transform3D.IDENTITY)
	var changed:Dictionary={}
	for id in maps:
		var region:NavigationRegion3D=sections[id+"_approach"]
		var mesh:NavigationMesh=region.navigation_mesh.duplicate()
		NavigationServer3D.bake_from_source_geometry_data(mesh,source)
		changed[id]=mesh
	for id in changed:sections[id+"_approach"].navigation_mesh=changed[id]
	invalidate_routes()
