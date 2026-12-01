extends RefCounted

const World = preload("res://scripts/test_world.gd")
const ANGLES := [0., .38, -.38, .78, -.78, 1.18, -1.18, 1.57, -1.57, 2.05, -2.05]

static func planar(p: Vector3) -> Vector2:
	return Vector2(p.x, p.z)

static func box_distance(p: Vector2, low: Vector2, high: Vector2) -> float:
	var d := (p - (low + high) * .5).abs() - (high - low) * .5
	return d.max(Vector2.ZERO).length() + minf(maxf(d.x, d.y), 0.)

static func obstacle_distance(p: Vector2, obstacle: Dictionary) -> float:
	if obstacle.has("box"):
		var b: Dictionary = obstacle.box
		return box_distance(p, Vector2(b.minX,b.minZ), Vector2(b.maxX,b.maxZ))
	if obstacle.has("radius"):
		return p.distance_to(Vector2(obstacle.x, obstacle.z)) - float(obstacle.radius)
	return INF

static func refresh_obstacles(yard, member: Dictionary, at: Vector2) -> void:
	var all: Array = yard.scenery.collision_obstacles
	if member.get("obstacle_count", -1) == all.size() and at.distance_squared_to(member.obstacle_origin) < 1.:
		return
	var nearby: Array[Dictionary] = []
	for obstacle in all:
		if obstacle_distance(at, obstacle) > 4.:
			continue
		# The bird coop's solid player proxy encloses the interior roost.
		if yard.birds and obstacle.has("box"):
			var b: Dictionary = obstacle.box
			var centre := Vector2(b.minX+b.maxX, b.minZ+b.maxZ)*.5
			if centre.distance_to(planar(yard.global_position)+Vector2(0,.03)) < .01:
				continue
		nearby.append(obstacle)
	member.obstacle_origin = at
	member.obstacle_count = all.size()
	member.nearby_obstacles = nearby
	var solids: Array[CollisionShape3D] = []
	for shape in yard.scenery.animal_solids:
		if is_instance_valid(shape) and planar(shape.global_position).distance_squared_to(at)<64.:
			solids.append(shape)
	member.nearby_solids=solids
	var roads: Array = []
	if yard.roadside:
		for road in World.config().roads:
			for i in range(1,road.points.size()):
				var a := Vector2(road.points[i-1][0],road.points[i-1][1])
				var b := Vector2(road.points[i][0],road.points[i][1])
				if a == b:
					continue
				var half_width := float(road.width)*.5
				if at.distance_to(Geometry2D.get_closest_point_to_segment(at,a,b)) < half_width+4.:
					roads.append([a,b,half_width])
	member.nearby_roads = roads

# Door and gate leaves swing from local +/-X toward -Z. Reserve the arc
# while the tween runs so an approaching animal cannot enter between frames.
static func swing_gap(shape:CollisionShape3D, world_point:Vector3) -> float:
	var hinge:Node3D=shape.get_parent()
	var frame:Node3D=hinge.get_parent()
	var at:=frame.to_local(world_point)-hinge.position
	var point:=Vector2(at.x*signf(shape.position.x),-at.z)
	var length:float=shape.shape.size.x
	if point.x>=0. and point.y>=0.: return maxf(0.,point.length()-length)
	var edge:=Vector2(clampf(point.x,0.,length),clampf(point.y,0.,length))
	return point.distance_to(edge)

static func animal_in_swing(leaves:Array) -> bool:
	for leaf:Node3D in leaves:
		var shape:=leaf.get_node_or_null("CollisionShape3D") as CollisionShape3D
		if not shape: 
			for child in leaf.get_children():
				if child is CollisionShape3D:
					shape=child
					break
		if not shape: continue
		for actor:Node3D in leaf.get_tree().get_nodes_in_group(&"village_animals"):
			var r:=float(actor.get_meta(&"contact_radius"))
			var delta:=actor.global_position.y-shape.global_position.y
			if delta>shape.shape.size.y*.5 or delta+r*1.8< -shape.shape.size.y*.5: continue
			if swing_gap(shape,actor.global_position)<r+.06: return true
	return false

static func clearance(yard, member: Dictionary, p: Vector2, feet: float, game) -> float:
	var radius: float = member.radius
	var result := INF
	for obstacle in member.nearby_obstacles:
		if obstacle.get("disabled",false) or obstacle.get("maxY",INF) <= feet+.21 or obstacle.get("minY",-INF) >= feet+maxf(.45,radius*2.):
			continue
		result = minf(result,obstacle_distance(p,obstacle)-radius)
	for shape:CollisionShape3D in member.get("nearby_solids",[]):
		if shape.disabled: continue
		var half:Vector3=shape.shape.size*.5
		var center:=shape.global_position
		if center.y+half.y<feet+.045 or center.y-half.y>feet+radius*1.8: continue
		var probe:=Vector3(p.x,center.y,p.y)
		var swing:Tween=shape.get_parent().get_meta(&"animal_swing",null) if shape.get_parent().has_meta(&"animal_swing") else null
		if swing and swing.is_running():
			result=minf(result,swing_gap(shape,probe)-radius-.06)
		var at:=shape.to_local(probe)
		result=minf(result,box_distance(planar(at),-planar(half),planar(half))-radius)
	for road in member.nearby_roads:
		result = minf(result,p.distance_to(Geometry2D.get_closest_point_to_segment(p,road[0],road[1]))-float(road[2])-radius)
	for other in yard.flock:
		if other.body == member.body:
			continue
		var pos: Vector3 = other.body.global_position
		if absf(pos.y-feet) < .5:
			result = minf(result,p.distance_to(planar(pos))-float(other.radius)-radius)
	if game and "walker" in game and game.walker and game.policy.is_on_foot():
		var pos: Vector3 = game.walker.global_position
		if absf(pos.y-feet)<1.6:
			var centre:=planar(pos)
			var prediction:Vector2=member.get("walker_prediction",centre)
			if prediction.distance_squared_to(centre)>.00001:
				centre=Geometry2D.get_closest_point_to_segment(p,centre,prediction)
			result=minf(result,p.distance_to(centre)-.32-radius)
	if game and "jeep" in game and game.jeep and game.jeep.visible:
		var jeep: Node3D = game.jeep
		if absf(yard.scenery.height_at(jeep.global_position.x,jeep.global_position.z)-feet)<2.:
			var local := planar(jeep.to_local(Vector3(p.x,feet,p.y)))
			result = minf(result,box_distance(local,Vector2(-.87,-1.9),Vector2(.87,1.9))-radius)
	return result

# Sweeping the centre alone misses a long muzzle or tail when the body turns
# beside someone. Measure the proposed oriented footprint against their feet.
static func walker_gap(yard, member: Dictionary, position: Vector2, feet: float, yaw: float, game) -> float:
	if not game or not ("walker" in game) or not game.walker or not game.policy.is_on_foot():
		return INF
	var walker: Vector3 = game.walker.global_position
	var bounds: AABB = yard.CONTACT_BOUNDS[member.id]
	if walker.y >= feet + bounds.end.y or walker.y + 1.8 <= feet:
		return INF
	var offset := (planar(walker) - position).rotated(yaw)
	return box_distance(offset, planar(bounds.position), planar(bounds.end)) - .32

static func route(yard, member: Dictionary, here: Vector2, goal: Vector2) -> Array[Vector2]:
	var path: Array[Vector2] = []
	if not yard.roadside:
		if yard.birds and member.id in ["rooster","hen_red","hen_buff"]:
			var lane := clampf(goal.x if goal.y > -.4 else here.x,-.25,.25)
			var foot := Vector2(lane,-1.32)
			var door := Vector2(lane,-.46)
			if goal.y > door.y and here.y < door.y:
				if here.y <= foot.y+.03:
					path.append(foot)
				path.append(door)
			elif here.y > door.y and goal.y <= foot.y+.03:
				path.append(door)
				path.append(foot)
		elif member.id in ["cow","ox","calf"] and (here.y < -1.55) != (goal.y < -1.55):
			path.append(Vector2(clampf(goal.x,-.85,.85),-1.55))
	path.append(goal)
	return path

# Ramp angular speed in and out of a turn. The stopping distance keeps a
# redirected animal from snapping to its new bearing on the last step.
static func turn_step(member: Dictionary, error: float, dt: float, max_rate: float) -> float:
	var acceleration := max_rate * 5.
	var rate := signf(error)*minf(max_rate,sqrt(2.*acceleration*absf(error)))
	var previous: float = member.get("turn_velocity",0.)
	member.turn_velocity = move_toward(previous,rate,acceleration*dt)
	var travel: float = member.turn_velocity*dt
	if signf(travel)==signf(error) and absf(travel)>=absf(error):
		member.turn_velocity=0.
		return error
	return travel

static func step(yard, member: Dictionary, dt: float, speed: float) -> bool:
	var body: Node3D = member.body
	var here := planar(body.position)
	var goal := planar(member.target)
	if member.get("route_goal") != goal:
		member.route_goal = goal
		member.route_points = route(yard,member,here,goal)
	var points: Array = member.route_points
	while not points.is_empty() and here.distance_to(points[0]) < .018:
		points.pop_front()
	if points.is_empty():
		member.walk_velocity = Vector2.ZERO
		member.stride_speed = 0.
		return true
	if dt <= 0.:
		return false
	var toward: Vector2 = points[0]-here
	var desired := toward.normalized()
	var origin := planar(body.global_position)
	var feet := body.global_position.y
	var game = yard.scenery.get_parent()
	refresh_obstacles(yard,member,origin)
	var initial := clearance(yard,member,origin,feet,game)
	var velocity: Vector2 = member.get("walk_velocity",Vector2.ZERO)
	var lookahead := minf(toward.length(),.24+speed*.32)
	var stride := minf(speed*dt,toward.length())
	var best := -INF
	var chosen := Vector2.ZERO
	for angle in ANGLES:
		var direction := desired.rotated(angle)
		var next_velocity := velocity.move_toward(direction*speed,dt*maxf(2.,speed*5.))
		var delta := (next_velocity*dt).limit_length(stride)
		var clear := clearance(yard,member,origin+delta,feet,game)
		if clear < 0. and clear <= initial+.00001:
			continue
		var ahead := clearance(yard,member,origin+direction*lookahead,feet,game)
		var score := desired.dot(direction)+.18*direction.dot(velocity.normalized())+clampf(ahead/.28,-2.,1.)*1.6
		if initial<0.:
			score += (clear-initial)/maxf(stride,.00001)*4.
		if score>best:
			best=score
			chosen=direction
		if angle == 0. and ahead >= (0. if toward.length() <= lookahead+.01 else .12) and clear >= 0.:
			break
	# The feet follow the body's heading. A target behind the animal first
	# produces a stepped pivot, then forward motion as the shoulders line up.
	var previous_yaw := body.rotation.y
	var movement := Vector2.ZERO
	if chosen != Vector2.ZERO:
		var turn_rate := clampf(2.7 / sqrt(float(member.radius)), 2.7, 5.8)
		var error := angle_difference(previous_yaw,-atan2(chosen.y,chosen.x))
		body.rotation.y = previous_yaw + turn_step(member,error,dt,turn_rate)
		var facing := Vector2(cos(body.rotation.y),-sin(body.rotation.y))
		var alignment := smoothstep(.35,.98,facing.dot(chosen))
		var braking_speed := sqrt(2. * maxf(2.,speed*5.) * toward.length())
		var target_speed := minf(speed,braking_speed) * alignment
		var pace := move_toward(velocity.length(),target_speed,dt*maxf(2.,speed*5.))
		movement = facing * minf(pace*dt,toward.length())
		var gap := clearance(yard,member,origin+movement,feet,game)
		if gap < 0. and gap <= initial+.00001:
			movement=Vector2.ZERO
		var body_gap := walker_gap(yard,member,origin+movement,feet,body.rotation.y,game)
		if body_gap < 0. and body_gap < walker_gap(yard,member,origin,feet,previous_yaw,game):
			body.rotation.y = previous_yaw
			movement = Vector2.ZERO
	member.walk_velocity=movement/dt
	var next := here+movement
	body.position = Vector3(next.x,ground_height(yard,member,next),next.y)
	var pivot_speed := absf(angle_difference(previous_yaw,body.rotation.y))*float(member.radius)*.55/dt
	member.stride_speed = maxf(pivot_speed,movement.length()/dt)
	return false

static func ground_height(yard, member: Dictionary, at: Vector2) -> float:
	var ground: float = yard.ground(Vector3(at.x,0,at.y))
	if yard.birds and member.id in ["rooster","hen_red","hen_buff"] and not yard.roadside and at.y > -1.32 and absf(at.x)<.85 and at.y<=.45:
		return lerpf(ground,.68,smoothstep(-1.32,-.1,at.y))
	return ground

static func align_to_ground(yard, member: Dictionary, dt: float) -> void:
	var body: Node3D=member.body
	var at:=planar(body.position)
	var yaw:=body.rotation.y
	if not member.has("support_at") or at.distance_squared_to(member.support_at)>.008 or absf(angle_difference(member.support_yaw,yaw))>.12:
		var forward:=Vector2(cos(yaw),-sin(yaw))
		var side:=Vector2(-forward.y,forward.x)
		var half_length:=float(member.radius)*.74
		var half_width:=float(member.radius)*.37
		var rise:=ground_height(yard,member,at+forward*half_length)-ground_height(yard,member,at-forward*half_length)
		var cross_rise:=ground_height(yard,member,at+side*half_width)-ground_height(yard,member,at-side*half_width)
		member.support_pitch=clampf(atan2(rise,2.*half_length),-.52,.52)
		member.support_roll=clampf(-atan2(cross_rise,2.*half_width),-.38,.38)
		member.support_at=at
		member.support_yaw=yaw
	member.model.rotation.z=rotate_toward(member.model.rotation.z,member.support_pitch,dt*2.4)
	member.model.rotation.x=rotate_toward(member.model.rotation.x,member.support_roll,dt*2.4)
