extends Node3D
## Vellam theval. Each passing wooden scoop sends one load down the flume.
const Limb = preload("res://adventure/limb_pose.gd")
const AXLE := Vector3(0,.51,0)
const SEAT := Vector3(0,1.14,-.84)
const RADIUS := .575
const PITCH := TAU/12.
const ROUND := 4.4
const BANK := Vector3(.73,.16,-1.54)
const LOWER_STEP := Vector3(.73,.39,-1.18)
const LANDING := Vector3(.73,.66,-.64)
const STEP_TIME := .49
const CLIMB := 6.
var phase := ""
var climb := 0.
var bank_root := Vector3.ZERO
var bank_feet := {}
var hip_height := .90
var leg_reach := {}
var sole_offsets := {}
const STROKE_ARC := 2. * PITCH
const STANCE := .54
const TREAD_TILT := 1.08
var field:Node3D
var rotor := Node3D.new()
var flow := preload("res://adventure/water_lift_flow.gd").new()
var active := false
var elapsed := 0.
var angle := 0.
var stroke_clock := 0.
var litres := 0.
var batches := {}

func approach_point() -> Vector3:
	return to_global(BANK)

func nearby(at:Vector3) -> bool:
	return is_inside_tree() and at.distance_to(approach_point()) < 2.

func material(tint:String,roughness:float=.85) -> ShaderMaterial:
	var result:=ShaderMaterial.new()
	result.shader=preload("res://adventure/water_lift_surface.gdshader")
	result.set_shader_parameter("tint",Color(tint))
	result.set_shader_parameter("roughness",roughness)
	return result

# Bake fixed pieces sharing a finish into one surface per finish.
func piece(mesh:Mesh,transform_value:Transform3D,finish:Material) -> void:
	if not batches.has(finish):
		var surface:=SurfaceTool.new()
		surface.begin(Mesh.PRIMITIVE_TRIANGLES)
		batches[finish]=surface
	batches[finish].append_from(mesh,0,transform_value)

func bake(parent:Node3D) -> void:
	for finish in batches:
		var node:=MeshInstance3D.new()
		node.mesh=batches[finish].commit()
		node.material_override=finish
		parent.add_child(node)
	batches.clear()

func box(size_value:Vector3,at:Vector3,finish:Material,frame:Basis=Basis.IDENTITY) -> void:
	var mesh:=BoxMesh.new()
	mesh.size=size_value
	piece(mesh,Transform3D(frame,at),finish)

func pole(a:Vector3,b:Vector3,radius:float,finish:Material) -> void:
	var axis:=(b-a).normalized()
	var tangent:=axis.cross(Vector3.FORWARD if absf(axis.z)<.9 else Vector3.RIGHT).normalized()
	var mesh:=CylinderMesh.new()
	mesh.radial_segments=10
	mesh.rings=0
	mesh.top_radius=radius*.96
	mesh.bottom_radius=radius
	mesh.height=a.distance_to(b)
	piece(mesh,Transform3D(Basis(tangent,axis,tangent.cross(axis)),(a+b)*.5),finish)

func add_contact(body:StaticBody3D,shape_value:Shape3D,at:Vector3,tilt:Vector3=Vector3.ZERO) -> void:
	var collider:=CollisionShape3D.new()
	collider.shape=shape_value
	collider.position=at
	collider.rotation=tilt
	body.add_child(collider)

func configure(source:Node3D) -> void:
	field=source
	position=Vector3(-28,0,19)
	rotation.y=-PI*.5
	add_child(rotor)
	rotor.name="ScoopWheel"
	rotor.position=AXLE
	add_child(flow)
	flow.name="FlumeWater"
	var bamboo:=material("#9d8659")
	var joints:=material("#665539")
	var coir:=material("#92774b")
	var wood:=material("#664b34")
	var wet_wood:=material("#46392b",.6)
	# Four splayed bamboo uprights carry a lashed seat and a handrail.
	for side in [-1.,1.]:
		var x:=.40*float(side)
		for z in [-1.04,-.18 if side>0. else -.39]:
			var base:=Vector3(x*1.17,-.08,z-.10)
			var top:=Vector3(x,1.53 if z>-.5 else 1.27,z)
			pole(base,top,.043,bamboo)
			for k in [1,2,3,4]:
				var node:=base.lerp(top,k/5.)
				pole(node,node+Vector3.UP*.018,.046,joints)
		pole(Vector3(x,.18,-1.15),Vector3(x,1.11,-.72),.029,bamboo)
		pole(Vector3(x,1.115,-1.13),Vector3(x,1.115,-.68),.043,bamboo)
		pole(Vector3(x,.1,.16),Vector3(x,.54,-.04),.06,wet_wood)
		pole(Vector3(x,.10,-.25),Vector3(x,.54,-.04),.06,wet_wood)
		for z in [-1.04,-.18 if side>0. else -.39]:
			for k in 4:
				pole(Vector3(x,1.075+.019*k,z),Vector3(x,1.09+.019*k,z),.062,coir)
	pole(Vector3(.4,1.50,-.18),Vector3(.4,1.50,-.39),.038,bamboo)
	pole(Vector3(-.51,1.50,-.39),Vector3(.51,1.50,-.39),.038,bamboo)
	for k in 4:
		var z:=SEAT.z-.12+k*.078
		pole(Vector3(-.46,1.115,z),Vector3(.46,1.115,z),.04,bamboo)
	pole(Vector3(-.52,AXLE.y,0),Vector3(.52,AXLE.y,0),.066,wet_wood)
	# Side entry leaves the saddle behind the operator's knees during transfer.
	for support in [LOWER_STEP,LANDING]:
		var plank:Vector3=support
		box(Vector3(.52,.07,.27),plank-Vector3.UP*.035,wood)
		for offset in [-.20,.20]:
			var top:=plank+Vector3.RIGHT*float(offset)
			pole(Vector3(top.x,-.08,top.z),top,.035,bamboo)
	pole(Vector3(1.04,-.08,-1.37),Vector3(1.04,1.24,-1.37),.038,bamboo)
	pole(Vector3(1.04,-.08,-.52),Vector3(1.04,1.65,-.52),.038,bamboo)
	pole(Vector3(1.04,1.24,-1.37),Vector3(1.04,1.65,-.52),.039,bamboo)
	pole(Vector3(.92,1.65,-.40),Vector3(.4,1.50,-.39),.038,bamboo)
	pole(Vector3(1.04,1.65,-.52),Vector3(.92,1.65,-.40),.038,bamboo)
	# A shallow timber sluice spans the bank and spills inside the first bed.
	var slope:=.14
	var frame:=Basis(Vector3.RIGHT,slope)
	var channel_start:=Vector3(0,.66,.51)
	var length:=2.37
	var center:=channel_start+frame.z*length*.5
	box(Vector3(.48,.045,length),center,wood,frame)
	for side in [-1.,1.]:
		box(Vector3(.036,.15,length),center+frame.y*.05+Vector3.RIGHT*.233*float(side),wet_wood,frame)
		for z in [1.15,2.42]:
			pole(Vector3(.21*float(side),0,z),Vector3(.21*float(side),.62-(z-.5)*.14,z),.031,wood)
	bake(self)
	var supports:=StaticBody3D.new()
	supports.collision_layer=1
	supports.collision_mask=0
	add_child(supports)
	for support in [LOWER_STEP,LANDING]:
		var plank_shape:=BoxShape3D.new()
		plank_shape.size=Vector3(.52,.07,.27)
		add_contact(supports,plank_shape,support-Vector3.UP*.035)
	var wheel_shape:=CylinderShape3D.new()
	wheel_shape.radius=RADIUS
	wheel_shape.height=.56
	add_contact(supports,wheel_shape,AXLE,Vector3(0,0,PI*.5))
	var seat_shape:=BoxShape3D.new()
	seat_shape.size=Vector3(.9,.10,.36)
	add_contact(supports,seat_shape,SEAT)
	var sluice_shape:=BoxShape3D.new()
	sluice_shape.size=Vector3(.5,.14,length)
	add_contact(supports,sluice_shape,center,Vector3(slope,0,0))
	for k in 12:
		var joint:=Basis(Vector3.RIGHT,k*PITCH)
		var next:=Basis(Vector3.RIGHT,(k+1)*PITCH)
		for side in [-1.,1.]:
			var flank:=Vector3.RIGHT*.263*float(side)
			pole(flank+joint.y*.49,flank+next.y*.49,.026,wood)
			if k%2==0:
				pole(flank+joint.y*.055,flank+joint.y*.51,.025,wet_wood)
		box(Vector3(.56,.16,.038),joint.y*(RADIUS-.08),wood,joint)
		# Wide outer cleat bears the ball of the foot as the scoop descends.
		box(Vector3(.54,.026,.12),joint.y*RADIUS,wet_wood,joint*Basis(Vector3.RIGHT,TREAD_TILT))
		box(Vector3(.54,.033,.10),joint.y*(RADIUS-.15)-joint.z*.038,wet_wood,joint)
	bake(rotor)
	flow.configure(channel_start,frame,length)

func advance_wheel(dt:float) -> void:
	var previous_angle:=angle
	var prior:=floori(angle/PITCH)
	# Torque builds through each loaded downstroke and eases at handover.
	var previous_clock:=stroke_clock
	stroke_clock+=dt*.95
	var clock:=stroke_clock
	angle+=clock-previous_clock+.038*(sin(PI*previous_clock/PITCH)-sin(PI*clock/PITCH))
	rotor.rotation.x=-fmod(angle,TAU)
	for index in range(prior+1,floori(angle/PITCH)+1):
		flow.release(index,(angle-index*PITCH)*dt/maxf(angle-previous_angle,.00001))
		litres+=flow.SCOOP_LITRES
	flow.wheel_angle=angle
	# A board enters the canal on the descending side at this radius.
	var entry:=TAU-acos((.042-AXLE.y)/RADIUS)
	if floori((angle+entry)/PITCH)>floori((previous_angle+entry)/PITCH):
		field.disturb_water(to_global(AXLE+Basis(Vector3.RIGHT,entry).y*RADIUS),.48)

func advance_flow(dt:float) -> void:
	if dt<=0. or not flow.needs_tick():return
	var depth:=0.
	if field.plots.size()>field.FEEDER:
		depth=float(field.scenery.life.paddy_depth[field.FEEDER])
	var discharged:=flow.advance(dt,.021+depth)
	if flow.impact_started:field.disturb_water(to_global(flow.impact_point),.71)
	if discharged>0.:field.receive_wheel_water(discharged)

func begin(game) -> void:
	if active or game.walker.locked or not game.policy.is_on_foot() or not nearby(game.walker.global_position):
		return
	game.set_menu(false)
	game.walker.lock(true)
	game.person.request_motion("Standing",.16)
	active=true
	phase="approach"
	elapsed=0.
	climb=0.
	litres=0.
	game.tell("Vellam theval · E to step down",3.)

func status_text() -> String:
	match phase:
		"approach": return "Approaching the wheel"
		"climb": return "Climbing onto the wheel"
		"tread": return "Treading the wheel"
		"descend": return "Stepping down to the bank"
	return ""

func update(game,dt:float) -> void:
	if not active:
		return
	if dt<=0.:
		if phase!="approach":
			apply_climb_pose(game)
		return
	var delta:=dt*maxf(.80,float(game.walker.gait.action))
	if phase=="approach":
		approach_bank(game,delta)
		return
	if phase=="climb":
		climb=minf(CLIMB,climb+delta/STEP_TIME)
		if climb>=CLIMB:
			phase="tread"
			elapsed=0.
	elif phase=="tread":
		var tread_dt:=minf(delta,ROUND-elapsed)
		advance_wheel(tread_dt)
		elapsed+=tread_dt
		if elapsed>=ROUND:
			stop(game)
	else:
		climb=maxf(0.,climb-delta/STEP_TIME)
	apply_climb_pose(game)
	if phase=="descend" and climb<=0.:
		finish_on_bank(game)

func approach_bank(game,dt:float) -> void:
	var walker:CharacterBody3D=game.walker
	var offset:=approach_point()-walker.global_position
	offset.y=0.
	elapsed+=dt
	if offset.length()>.025:
		var move:=offset.limit_length(1.55*dt)
		var collision:=walker.move_and_collide(move)
		if collision:
			walker.move_and_collide(collision.get_remainder().slide(collision.get_normal()))
		walker.move_and_collide(Vector3.DOWN*minf(.22,dt*3.))
		walker.rotation.y=rotate_toward(walker.rotation.y,atan2(offset.x,offset.z),dt*5.)
		game.person.locomotion(1.4,false)
		if elapsed>2.8:
			finish_on_bank(game)
			game.tell("The steps are blocked · approach along the bank",3.)
		return
	game.person.request_motion("Standing",.16)
	var yaw:=global_basis.get_euler().y
	walker.rotation.y=rotate_toward(walker.rotation.y,yaw,dt*5.)
	if absf(angle_difference(walker.rotation.y,yaw))>.01:
		return
	walker.move_and_collide(Vector3.DOWN*.18)
	bank_root=walker.global_position
	game.person._supported_pose_base(0.)
	hip_height=game.person.world_point("pelvis").y-bank_root.y
	for side in ["l","r"]:
		var ankle:Vector3=game.person.world_point("foot_"+side)
		var knee:Vector3=game.person.world_point("calf_"+side)
		var ankle_id:int=game.person.rig.find_bone("foot_"+side)
		var ball_id:int=game.person.rig.find_bone("ball_"+side)
		var rest_delta:Vector3=game.person.rig.get_bone_global_rest(ball_id).origin-game.person.rig.get_bone_global_rest(ankle_id).origin
		sole_offsets[side]=global_basis.inverse()*(game.person.rig.global_basis*rest_delta)-Vector3.UP*.018*float(game.person.body_scale.y)
		leg_reach[side]=game.person.world_point("thigh_"+side).distance_to(knee)+knee.distance_to(ankle)-.008
		var ray:=PhysicsRayQueryParameters3D.create(ankle+Vector3.UP*.28,ankle+Vector3.DOWN*.48,walker.collision_mask,[walker.get_rid()])
		var ground:=get_world_3d().direct_space_state.intersect_ray(ray)
		if not ground.is_empty():
			ankle.y=ground.position.y+(ankle.y-bank_root.y)
		bank_feet[side]=to_local(ankle)
	walker.set_collision(false)
	game.person.request_motion("Chair",.25)
	phase="climb"

func step_progress(first:float,last:float) -> float:
	return smoothstep(first,last,climb)

func ankle_target(side:String) -> Vector3:
	var left:=side=="l"
	var lateral:=1. if left else -1.
	var stagger:=0. if left else 1.
	var clearance:=Vector3(lateral*.12,.078,-.035)
	var target:Vector3=bank_feet[side]
	for step in [[LOWER_STEP+clearance,stagger],[LANDING+clearance,2.+stagger],
			[to_local(tread_point(lateral)),5. if left else 4.]]:
		var start:=float(step[1])
		var next:Vector3=step[0]
		if climb<=start:
			break
		var t:=clampf(climb-start,0.,1.)
		target=target.lerp(next,smoothstep(0.,1.,t))+Vector3.UP*.13*sin(PI*t)
	return target

func apply_climb_pose(game) -> void:
	var actor=game.person
	var left:=ankle_target("l")
	var right:=ankle_target("r")
	var sit:=step_progress(3.9,5.7)
	var center:Vector3=(left+right)*.5
	var hip:=Vector3(center.x,center.y+hip_height-.078,center.z+.035)
	# Carry weight on the planted foot before sliding the hips onto the saddle.
	var moving_left:=climb<1. or (climb>=2. and climb<3.) or climb>5.
	hip.x+=(-.052 if moving_left else .052)*sin(PI*fposmod(climb,1.))
	var standing_x:=hip.x
	hip=hip.lerp(SEAT+Vector3.UP*.115*float(actor.body_scale.y),sit)
	hip.x=lerpf(standing_x,SEAT.x,step_progress(4.5,5.8))
	actor._supported_pose_base(sit)
	# Limit the pelvis to both legs' reach, especially while the trailing foot
	# is still loaded on the lower rung and the other knee is rising.
	for side in ["l","r"]:
		var ankle:Vector3=left if side=="l" else right
		var socket:Vector3=hip+global_basis.inverse()*(actor.world_point("thigh_"+side)-actor.world_point("pelvis"))
		var planar:=Vector2(socket.x-ankle.x,socket.z-ankle.z)
		var reach:float=leg_reach[side]
		var available_height:=sqrt(maxf(.001,reach*reach-planar.length_squared()))
		hip.y-=maxf(0.,socket.y-ankle.y-available_height)
	var root_at:=hip-Vector3.UP*hip_height
	game.walker.global_transform=Transform3D(global_basis,bank_root.lerp(to_global(root_at),step_progress(0.,.5)))
	actor.place_pelvis(to_global(hip),step_progress(0.,.35))
	actor.upright(step_progress(0.,.65),.07)
	for side in ["l","r"]:
		var lateral:=1. if side=="l" else -1.
		var foot:Vector3=left if side=="l" else right
		var ankle:String="foot_"+side
		var knee:=to_global(hip+Vector3(lateral*.17,-.20,.50))
		Limb.solve(actor.rig,"thigh_"+side,"calf_"+side,ankle,actor.rig.to_local(to_global(foot)),actor.rig.to_local(knee))
		var index:int=actor.rig.find_bone(ankle)
		var tilt:=tread_sample(lateral).y*step_progress(5. if side=="l" else 4.,6. if side=="l" else 5.)
		var axis:Vector3=(actor.rig.global_basis.inverse()*global_basis.x).normalized()
		Limb.set_global_rotation(actor.rig,index,Basis(axis,tilt)*actor.rig.get_bone_global_rest(index).basis.orthonormalized())
		actor.rig.force_update_all_bone_transforms()
		var grip:=Vector3(lateral*.21,1.50,-.39)
		grip.x=lerpf(.46,grip.x,step_progress(3.8,5.2))
		var weight:=step_progress(2.6,3.6)
		if side=="l":
			var rail:=Vector3(1.04,1.24,-1.37).lerp(Vector3(1.04,1.65,-.52),step_progress(.9,3.5))
			rail=rail.lerp(Vector3(.92,1.65,-.40),step_progress(4.25,4.65))
			rail=rail.lerp(Vector3(.4,1.50,-.39),step_progress(4.65,5.4))
			grip=rail.lerp(grip,step_progress(5.4,5.8))
			weight=step_progress(0.,.5)
		actor.reach_hand(side,to_global(grip),global_basis.y,global_basis.x*lateral,weight,.8)
	# The folded cotton caches have their own standing and chair waist heights.
	# Sample the same blend as the supported skeleton throughout both directions.
	actor.cotton.set_shader_parameter("transition",sit)
	actor.fit_seated_cloth()

func tread_sample(lateral:float) -> Vector3:
	var cycle:=fposmod(angle+(PITCH if lateral<0. else 0.),STROKE_ARC)/STROKE_ARC
	var stroke:=minf(cycle,STANCE)*STROKE_ARC
	var lift:=0.
	if cycle>STANCE:
		var recovery:=(cycle-STANCE)/(1.-STANCE)
		# Match the passing board velocity at release and at the next plant.
		stroke=stroke*(1.-smoothstep(0.,1.,recovery))+STROKE_ARC*(1.-STANCE)*recovery*(1.-recovery)*(1.-2.*recovery)
		lift=.055*pow(sin(PI*recovery),2.)
	var theta:=-2.*PITCH-stroke
	return Vector3(theta,theta+TREAD_TILT,lift)

func tread_point(lateral:float) -> Vector3:
	var sample:=tread_sample(lateral)
	var pad:=Basis(Vector3.RIGHT,sample.y)
	var cleat:=AXLE+Basis(Vector3.RIGHT,sample.x).y*RADIUS
	var sole:=cleat+Vector3.RIGHT*lateral*.14+pad.y*.013+(cleat-AXLE).normalized()*sample.z
	var offset:Vector3=sole_offsets.get("l" if lateral>0. else "r",Vector3(0,-.075,.085))
	return to_global(sole-pad*offset)

func stop(game) -> void:
	if not active:
		return
	if phase=="approach":
		finish_on_bank(game)
	else:
		phase="descend"

func finish_on_bank(game) -> void:
	active=false
	phase=""
	var walker:CharacterBody3D=game.walker
	walker.settle(walker.global_position,walker.rotation.y)
	game.person.request_motion("Standing",.18)
	game.person._set_texture("previous","Standing")
	game.tell("Vellam theval · %d litres lifted" % roundi(litres),3.)
