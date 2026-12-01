extends Node3D

const Model = preload("res://scripts/palm_squirrel_model.gd")
const World = preload("res://scripts/test_world.gd")
const POPULATION := 5
var game
var canopy := preload("res://scripts/palm_squirrel_canopy.gd").new()
var last_fruit_day := -1
var fruit_mesh := SphereMesh.new()
var squirrels: Array[Dictionary] = []
var tree_shapes := {}
var rng := RandomNumberGenerator.new()
var sense_clock := 0.
var threats: Array[Vector3] = []

func setup(village) -> void:
	game = village
	rng.seed = hash([game.scenery.life.livestock_seed,"palm squirrels"])
	var candidates: Array[MeshInstance3D] = []
	for tree: MeshInstance3D in game.scenery.vegetation_nodes:
		if tree.get_meta("species") in ["mango-tree","jackfruit-tree"] and not tree.has_meta("fallen"):
			candidates.append(tree)
	var anchors:Array[Vector3]=[Vector3.ZERO]
	for slot in [1,0,2,4]:
		if not game.scenery.homes.has(slot): continue
		var yard:Node3D=game.scenery.homes[slot].get_node_or_null("HomesteadLivestock")
		if not yard: continue
		for pet in yard.flock:
			if pet.id==("cat" if slot==1 else "dog"):
				anchors.append(yard.to_global(pet.start))
				break
	while squirrels.size()<POPULATION and not candidates.is_empty():
		var anchor:=anchors[mini(squirrels.size(),anchors.size()-1)]
		candidates.sort_custom(func(a,b): return a.global_position.distance_squared_to(anchor)<b.global_position.distance_squared_to(anchor))
		var tree:MeshInstance3D=candidates.pop_front()
		var close_neighbor := false
		for other in squirrels:
			if tree.global_position.distance_squared_to(other.tree.global_position)<36.: close_neighbor=true
		if close_neighbor: continue
		var s := habitat(tree,anchor)
		if s.is_empty(): continue
		var actor := Model.new()
		actor.name = "PalmSquirrel%d" % (squirrels.size()+1)
		add_child(actor)
		actor.configure()
		s.actor = actor
		actor.add_to_group("palm_squirrels")
		actor.set_meta("grounded",true)
		actor.set_meta("disturbed_at",-INF)
		actor.set_meta("disturbed_position",Vector3.ZERO)
		s.branch = {}
		s.canopy_index = 0.
		s.carrying = false
		s.eating = 0.
		s.night = false
		s.food = make_fruit(self)
		s.food.global_position = grounded(tree.to_global(s.sites[-1]))+Vector3.UP*.013
		s.mouth = make_fruit(actor.head)
		s.mouth.position = Vector3(0,-.012,-.062)
		s.mouth.hide()
		s.food.visible = ground_fruit_available(tree)
		s.nest = canopy.nest(tree,s.branches[0].at)
		actor.global_position = tree.to_global(s.sites[0])
		s.target = actor.global_position
		s.state = "forage"
		s.wait = rng.randf_range(.6,2.5)
		s.phase = rng.randf()*TAU
		s.height = 0.
		s.alarmed = false
		actor.rotation.y = rng.randf()*TAU
		squirrels.append(s)

func make_fruit(parent: Node3D) -> MeshInstance3D:
	if not fruit_mesh.material:
		fruit_mesh.radius=.017
		fruit_mesh.height=.025
		fruit_mesh.radial_segments=9
		fruit_mesh.rings=4
		var pulp:=StandardMaterial3D.new()
		pulp.albedo_color=Color("#d49b43")
		pulp.roughness=.82
		fruit_mesh.material=pulp
	var fruit:=MeshInstance3D.new()
	fruit.name="FruitMorsel"
	fruit.mesh=fruit_mesh
	fruit.scale.z=1.4
	fruit.visibility_range_end=22.
	parent.add_child(fruit)
	return fruit

func fruit_key(tree: Node3D) -> String:
	return "wildfruit_%d_%d"%[roundi(tree.global_position.x*100.),roundi(tree.global_position.z*100.)]

func tree_fruit_available(tree: Node3D) -> bool:
	if not is_instance_valid(tree) or not tree is MeshInstance3D or tree.has_meta("fallen") or not tree.is_visible_in_tree(): return false
	if tree.get_meta("species","") not in ["mango-tree","jackfruit-tree"]: return false
	# The same per-tree seasonal offset and maturity used by village_plant.gdshader.
	var p:=tree.global_position
	var seed:=fposmod(floorf(p.x*10.+.5)*.0371+floorf(p.z*10.+.5)*.0137,1.)
	var days:float=game.scenery.life.days
	var phase:=fposmod(days/365.+seed*.13,1.)
	if phase<.43 or phase>.85: return false
	var maturity=tree.get_instance_shader_parameter("maturity")
	if maturity!=null and (float(maturity)<.18 or float(maturity)>.98): return false
	var record:Dictionary=game.scenery.life.plant_changes.get(fruit_key(tree),{})
	return int(record.get("crop",-1))!=floori(days/2.) or int(record.get("taken",0))<3

func take_tree_fruit(tree: Node3D) -> bool:
	if not tree_fruit_available(tree): return false
	var key:=fruit_key(tree)
	var crop:=floori(float(game.scenery.life.days)/2.)
	var record:Dictionary=game.scenery.life.plant_changes.get(key,{})
	var taken:=int(record.get("taken",0)) if int(record.get("crop",-1))==crop else 0
	record["crop"]=crop
	record["taken"]=taken+1
	game.scenery.life.plant_changes[key]=record
	if taken+1==3:
		for s in squirrels:
			if s.tree==tree: s.food.hide()
	return true

func ground_fruit_available(tree: Node3D) -> bool:
	var record:Dictionary=game.scenery.life.plant_changes.get(fruit_key(tree),{})
	return record.get("ground_day",-1)!=floori(game.scenery.life.days) and tree_fruit_available(tree)

func take_ground_fruit(tree: Node3D) -> bool:
	if not ground_fruit_available(tree) or not take_tree_fruit(tree): return false
	game.scenery.life.plant_changes[fruit_key(tree)]["ground_day"]=floori(game.scenery.life.days)
	return true

func reserves_perch(at: Vector3) -> bool:
	for s in squirrels:
		if not s.branch.is_empty() and s.actor.visible and s.tree.to_global(s.branch.at).distance_squared_to(at)<.45*.45:
			return true
	return false

func branch_open(point: Vector3) -> bool:
	if reserves_perch(point): return false
	var birds=game.get_node_or_null("WildBirds")
	if birds:
		for b in birds.birds:
			if b.actor.global_position.distance_squared_to(point)<.45*.45 or b.goal.at.distance_squared_to(point)<.45*.45: return false
	return true

func choose_branch(s: Dictionary) -> void:
	for route in s.branches:
		if branch_open(s.tree.to_global(route.at)):
			s.branch=route
			s.canopy_index=0.
			return

func branch_rest(s:Dictionary) -> String:
	if not s.night: return "refuge"
	return "nest" if s.branch.at==s.branches[0].at else "roost"

func canopy_step(s: Dictionary, dt: float) -> void:
	var path:PackedVector3Array=s.branch.path
	var last:=path.size()-1
	var descending:bool=s.state=="branch_return"
	if descending and (s.alarmed or s.night) and not s.get("changing_branch",false):
		s.state="branch_climb"
		descending=false
	s.canopy_index=clampf(s.canopy_index+dt*(13. if not descending else -11.),0.,last)
	var i:=mini(int(s.canopy_index),last-1)
	var blend:float=s.canopy_index-i
	var local:Vector3=path[i].lerp(path[i+1],blend)
	var normal:Vector3=s.branch.normals[i].lerp(s.branch.normals[i+1],blend).normalized()
	var up:Vector3=(s.tree.global_basis*normal).normalized()
	var forward:Vector3=s.tree.global_basis*(path[i+1]-path[i])
	if descending: forward=-forward
	var across:=forward.cross(up).normalized()
	if across.length_squared()>.5: s.actor.global_basis=Basis(across,up,across.cross(up)).orthonormalized()
	s.actor.global_position=s.tree.to_global(local)+up*.006
	if s.canopy_index>=last:
		s.actor.global_basis=Basis.looking_at(s.tree.global_basis*Vector3(s.branch.facing),Vector3.UP)
		s.state=branch_rest(s)
		s.wait=rng.randf_range(2.5,5.)
		if s.carrying: s.eating=2.8
	elif descending and s.canopy_index<=0.:
		s.branch={}
		s.changing_branch=false
		s.state="descend"

func grounded(at: Vector3) -> Vector3:
	at.y = game.scenery.height_at(at.x,at.z)
	return at

func dry(at: Vector3) -> bool:
	return World.road_clearance(at.x,at.z)>.16 and game.world_extension.field.waterline(at)<at.y+.008

# Sample the actual mesh so feet follow trunk taper, lean and landscape growth.
func habitat(tree: MeshInstance3D, anchor:=Vector3.ZERO) -> Dictionary:
	if tree.scale.y*tree.mesh.get_aabb().size.y < 3.2: return {}
	if not tree_shapes.has(tree.mesh): tree_shapes[tree.mesh] = tree.mesh.generate_triangle_mesh()
	var shape: TriangleMesh = tree_shapes[tree.mesh]
	var center := grounded(tree.global_position)
	var preferred := Vector3(anchor.x-center.x,0,anchor.z-center.z).normalized()
	if preferred.is_zero_approx(): preferred = Vector3.RIGHT
	for turn in [0.,1.57,-1.57,PI]:
		var out := preferred.rotated(Vector3.UP,turn)
		var bark := PackedVector3Array()
		for i in 11:
			var p := center + Vector3.UP*(.045+.13*i)
			var hit := shape.intersect_segment(tree.to_local(p+out*.95),tree.to_local(p-out*.35))
			if hit.is_empty(): break
			var local: Vector3 = hit.position
			if bark.size()>0 and tree.to_global(bark[-1]).distance_to(tree.to_global(local))>.28: break
			bark.append(local)
		if bark.size()<10: continue
		var foot := grounded(tree.to_global(bark[0]))+out*.055
		var sites := PackedVector3Array()
		for j in 5:
			var at := grounded(foot+out.rotated(Vector3.UP,(j-2)*.32)*(.65+j*.21))
			if dry(at) and dry(grounded(at.lerp(foot,.5))) and dry(foot):
				sites.append(tree.to_local(at))
		if sites.size()<3: continue
		var site:={"tree":tree,"out":out,"bark":bark,"foot":tree.to_local(foot),"sites":sites}
		site.branches=canopy.routes(site)
		if not site.branches.is_empty(): return site
	return {}

func collect_threats() -> void:
	threats.clear()
	if game.walker and game.policy.is_on_foot(): threats.append(game.walker.global_position)
	for resident: Node3D in get_tree().get_nodes_in_group("village_residents"):
		if resident.is_visible_in_tree(): threats.append(resident.global_position)
	for pet: Node3D in get_tree().get_nodes_in_group("village_animals"):
		if String(pet.name) in ["Dog","Cat"] and pet.is_visible_in_tree(): threats.append(pet.global_position)
	if game.jeep and game.jeep.is_visible_in_tree(): threats.append(game.jeep.global_position)

func is_threatened(at: Vector3) -> bool:
	for p in threats:
		var d := Vector2(p.x-at.x,p.z-at.z)
		if absf(at.y-p.y)<2.2 and d.length_squared()<11.: return true
	return false

func route_clear(s: Dictionary, a: Vector3, b: Vector3) -> bool:
	if not dry(b): return false
	if game.jeep and game.jeep.is_visible_in_tree():
		var j: Vector3 = game.jeep.to_local(b)
		if absf(j.y)<2.2 and absf(j.x)<1.0 and absf(j.z)<2.1: return false
	var ray := PhysicsRayQueryParameters3D.create(a+Vector3.UP*.054,b+Vector3.UP*.054,3)
	var proxy: int = s.tree.get_meta("proxy",-1)
	if proxy>=0 and proxy<game.world_extension.colliders.size():
		ray.exclude = [game.world_extension.colliders[proxy].get_rid()]
	ray.hit_from_inside = true
	return get_world_3d().direct_space_state.intersect_ray(ray).is_empty()

func scurry(s: Dictionary, dt: float) -> void:
	var actor: Node3D = s.actor
	var at := actor.global_position
	var direction: Vector3 = s.target-at
	direction.y = 0
	var distance := direction.length()
	if distance<.044:
		if s.state in ["escape","return_home"]:
			s.state = "climb"
			s.height = 0.
		elif s.state=="seek_food" and s.food.visible and take_ground_fruit(s.tree):
			s.food.hide()
			s.carrying=true
			s.mouth.show()
			s.state="return_home"
			s.target=grounded(s.tree.to_global(s.foot))
		else:
			s.state = "forage"
			s.wait = rng.randf_range(.8,3.3)
		return
	var speed := 2.1 if s.state=="escape" else .72
	var forward := direction/distance
	for angle in [0.,.52,-.52,1.1,-1.1]:
		var step := forward.rotated(Vector3.UP,angle)
		var dest := grounded(at+step*minf(distance,speed*dt))
		if route_clear(s,at,dest):
			actor.global_position = dest
			actor.rotation.y = atan2(-step.x,-step.z)
			return
	s.state = "pause"
	s.wait = .35

func on_trunk(s: Dictionary, dt: float) -> void:
	var last: float = s.bark.size()-1
	if s.state=="climb":
		s.height = minf(last,s.height+dt*11.)
		if s.height>=last:
			choose_branch(s)
			s.state = "branch_climb" if not s.branch.is_empty() else "trunk_wait"
			s.wait = 1.
	elif s.state=="trunk_wait":
		s.wait-=dt
		if s.wait<=0.:
			choose_branch(s)
			if not s.branch.is_empty(): s.state="branch_climb"
			elif not s.night and not s.alarmed and not s.carrying: s.state="descend"
			elif s.carrying:
				# A crowded canopy still leaves covered bark for this meal.
				s.carrying=false
				s.mouth.hide()
			s.wait=1.5
	elif s.alarmed or s.night:
		s.state = "climb"
	else:
		s.height = maxf(0.,s.height-dt*7.)
	var idx := mini(int(s.height),int(last)-1)
	var a: Vector3 = s.tree.to_global(s.bark[idx])
	var b: Vector3 = s.tree.to_global(s.bark[idx+1])
	var up := (b-a).normalized()
	var outward: Vector3 = s.out
	var x := outward.cross(-up).normalized()
	var descending: bool = s.state=="descend"
	var sign_y := -1. if descending else 1.
	s.actor.global_basis = Basis(x*sign_y,(-up).cross(x).normalized(),-up*sign_y)
	s.actor.global_position = a.lerp(b,s.height-idx)+outward*.008
	if descending and s.height<=0.:
		s.actor.global_position = grounded(s.tree.to_global(s.foot))
		s.actor.rotation = Vector3(0.,atan2(-outward.x,-outward.z),0.)
		s.state = "pause"
		s.wait = .5

func _physics_process(dt: float) -> void:
	if not game: return
	sense_clock -= dt
	var sense := sense_clock<=0.
	if sense:
		collect_threats()
		sense_clock = .16
	var days:float=game.scenery.life.days
	var hour:=fposmod(days*24.+16.,24.)
	var night:=hour>=17.5 or hour<6.
	var fruit_day:=floori(days)
	for s in squirrels:
		if not s.actor.visible: continue
		if s.tree.has_meta("fallen") or not s.tree.is_visible_in_tree():
			s.actor.hide()
			s.food.hide()
			s.branch={}
			s.actor.set_meta("grounded",false)
			continue
		s.night=night
		if fruit_day!=last_fruit_day:
			s.food.visible=not s.carrying and ground_fruit_available(s.tree)
			s.food.global_position=grounded(s.tree.to_global(s.sites[-1]))+Vector3.UP*.013
		if sense: s.alarmed = is_threatened(grounded(s.tree.to_global(s.foot))) or is_threatened(s.actor.global_position)
		if s.state in ["refuge","nest","roost"]:
			s.actor.global_position=s.tree.to_global(s.branch.at)+Vector3.UP*.006
			s.state=branch_rest(s)
			s.wait-=dt
			if s.carrying:
				s.eating-=dt
				if s.eating<=0.:
					s.carrying=false
					s.mouth.hide()
			if s.state=="roost" and s.wait<=0.:
				if branch_open(s.tree.to_global(s.branches[0].at)):
					s.changing_branch=true
					s.state="branch_return"
				s.wait=2.
			elif not night and not s.alarmed and s.wait<=0. and not s.carrying: s.state="branch_return"
		elif s.state in ["branch_climb","branch_return"]:
			canopy_step(s,dt)
		elif s.state in ["climb","trunk_wait","descend"]:
			on_trunk(s,dt)
		else:
			if s.alarmed:
				if s.state!="escape":
					s.actor.set_meta("disturbed_at",Time.get_ticks_msec()/1000.)
					s.actor.set_meta("disturbed_position",s.actor.global_position)
				s.state = "escape"
				s.target = grounded(s.tree.to_global(s.foot))
			elif s.night or s.carrying:
				s.state="return_home"
				s.target=grounded(s.tree.to_global(s.foot))
			if s.state in ["escape","scurry","seek_food","return_home"]:
				scurry(s,dt)
			else:
				s.wait -= dt
				if s.wait<=0.:
					if s.state=="forage":
						s.state = "pause"
						s.wait = rng.randf_range(.4,1.5)
					elif s.food.visible and tree_fruit_available(s.tree):
						s.target=grounded(s.food.global_position)
						s.state="seek_food"
					else:
						s.target = grounded(s.tree.to_global(s.sites[rng.randi_range(0,s.sites.size()-1)]))
						s.state = "scurry"
		var active: bool = s.state in ["escape","scurry","climb","descend","seek_food","return_home","branch_climb","branch_return"]
		var on_ground:bool=s.state in ["forage","pause","scurry","escape","seek_food","return_home"]
		s.actor.set_meta("grounded",on_ground)
		s.phase = fmod(s.phase+dt*(24. if active else .45 if s.state=="nest" else 2.8),TAU*100.)
		s.actor.pose(s.phase,active,s.state=="forage" or (s.carrying and s.state=="refuge"),s.state in ["pause","refuge"])
		if s.state=="nest": s.actor.head.rotation.x=-.43
	last_fruit_day=fruit_day
