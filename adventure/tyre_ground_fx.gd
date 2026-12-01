extends Node3D
## Tyre contacts live in world space so wakes and tracks stay behind the jeep.
const Water=preload("res://scripts/water_depth.gd")
const World=preload("res://scripts/test_world.gd")
const HUBS=["front_left_wheel","front_right_wheel","rear_left_wheel","rear_right_wheel"]
const IDS=["FL","FR","RL","RR"]
var contacts:Array[Dictionary]=[]
var drops:Array[Dictionary]=[]
var spray:MultiMesh
var fans:MultiMesh
var sheets:Array[Dictionary]=[]
var prints:MultiMesh
var next_print:=0
var rng:=RandomNumberGenerator.new()
var stains:Array[Decal]=[]
var grime:=PackedFloat32Array([0.,0.,0.,0.])
var water_fx
var wet_contacts:=0
var splash_count:=0

func batch(mesh:Mesh,limit:int)->MultiMesh:
	var mm:=MultiMesh.new()
	mm.transform_format=MultiMesh.TRANSFORM_3D
	mm.use_colors=true;mm.mesh=mesh;mm.instance_count=limit;mm.visible_instance_count=0
	var node:=MultiMeshInstance3D.new()
	node.multimesh=mm;node.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(node)
	return mm

func _ready()->void:
	water_fx=preload("res://adventure/water_effects.gd").new();add_child(water_fx)
	var bead:=SphereMesh.new()
	bead.radius=1.;bead.height=2.;bead.radial_segments=5;bead.rings=2
	var material:=StandardMaterial3D.new()
	material.vertex_color_use_as_albedo=true;material.vertex_color_is_srgb=true;material.roughness=.32
	bead.material=material
	material.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
	spray=batch(bead,144)
	fans=batch(splash_mesh(),28)
	var patch:=PlaneMesh.new();patch.size=Vector2.ONE
	var tread:=ShaderMaterial.new();tread.shader=preload("res://adventure/tyre_print.gdshader")
	tread.render_priority=-1
	patch.material=tread;prints=batch(patch,224)
	for i in 4:contacts.append({"pos":Vector3.INF,"spin":0.,"wet":false,"spacing":0.,"coat":0.,"wave_wait":0.})
	rng.seed=1980

func update(game,dt:float)->void:
	if dt<=0:return
	if stains.is_empty():fit_stains(game.jeep)
	wet_contacts=0
	for i in 4:
		var c:=contacts[i]
		var at:Vector3=game.jeep.nodes[HUBS[i]].global_position
		var spin:float=game.state.jeep.wheels[IDS[i]].turned
		var level:float=game.world_extension.field.waterline(at)
		var puddle:=false
		if not is_finite(level) and game.scenery.life.surface_depth_mm(at.x,at.z)>1.:
			level=World.height_at(at.x,at.z)+.023
			puddle=true
		var immersed:=is_finite(level) and at.y-.36<level+.04
		if immersed:wet_contacts+=1
		c.wave_wait=maxf(0.,float(c.wave_wait)-dt)
		var previous:Vector3=c.pos
		var travel:=Vector3(at.x-previous.x,0.,at.z-previous.z)
		var distance:=travel.length()
		var signed_roll:=(spin-float(c.spin))*.35
		var roll:=absf(signed_roll)
		var entry:=immersed and not bool(c.wet)
		c.pos=at;c.spin=spin;c.wet=immersed
		if not previous.is_finite() or distance>4.:
			c.spacing=0.;c.coat=0.;continue
		var advance:=maxf(distance,minf(roll,1.5))
		c.spacing+=advance
		var pace:=minf(11.,advance/dt)
		var bank:=Water.bund(at.x,at.z)>.025
		if immersed or bank:c.coat=1.
		else:c.coat=maxf(0.,c.coat-distance*.16)
		if not entry and c.spacing<.30:continue
		var stride:float=c.spacing
		c.spacing=fmod(c.spacing,.30)
		if pace<.08:continue
		# Project the tyre radius into its wheel plane toward the terrain.
		var axle:Vector3=game.jeep.nodes[HUBS[i]].global_basis.x.normalized()
		var normal:=ground_normal(at)
		var radial:Vector3=-normal.slide(axle).normalized()*float(game.state.geometry.wheelRadius)
		at.x+=radial.x
		at.z+=radial.z
		var ahead:Vector3=travel.normalized() if distance>.001 else -game.jeep.global_basis.z
		if roll>.002:
			var steer:=float(game.state.jeep.steered) if i<2 else 0.
			ahead=(-game.jeep.global_basis.z).rotated(Vector3.UP,steer)*signf(signed_roll)
		var side:Vector3=game.jeep.global_basis.x*(1. if i%2 else -1.)
		if bank or immersed:
			grime[i]=minf(1.,grime[i]+minf(stride,.8)*(.095 if immersed else .16))
			stains[i].visible=true
			stains[i].albedo_mix=grime[i]
		if immersed:
			var canal_depth:=Water.at(at.x,at.z)
			var bed:=.002-canal_depth if canal_depth>.004 else .021
			if float(game.state.jeep.wheels[IDS[i]].load)>80. and at.y-.36<bed+.12:
				var patch_at:=Vector3(at.x,bed+.008,at.z)
				if distance>.012 or Vector3(c.get("scuff",Vector3.INF)).distance_squared_to(patch_at)>.035:
					stamp(patch_at,ahead,stride,.9)
					c.scuff=patch_at
			at.y=level
			if not puddle and c.wave_wait<=0.:
				game.world_extension.field.disturb_water(at,clampf(.62+pace*.16,.62,1.5))
				c.wave_wait=.70+.06*i
			var spray_pace:=minf(pace,3.) if puddle else pace
			var jet:Vector3=(side*.65-ahead*.88).normalized()
			var axes:=Basis(Vector3.UP.cross(jet).normalized(),Vector3.UP,jet)
			var stamp_id:=floori(float(game.state.get("look",{}).get("time",0.))*8.)
			var depth:=maxf(.001,level-World.height_at(at.x,at.z))
			var strength:=clampf(.45+.065*spray_pace+.6*minf(depth,.4),.45,1.45)
			var emitted_before:int=water_fx.started
			if not water_fx.burst("wet-tyre",IDS[i],stamp_id,Transform3D(axes,at+side*.065),strength):
				throw_fan(at,side,ahead,spray_pace,true,entry)
			elif water_fx.started>emitted_before:splash_count+=1
		elif float(game.state.jeep.wheels[IDS[i]].load)>80. and (roll-distance>dt*.65 or game.scenery.life.moisture>.48):
			var surface:="laterite"
			for road in World.config().roads:
				if World.road_distance(at.x,at.z,road)<=float(road.width)*.5:
					surface=road.surface
					break
			var estate_surface:=World.Chunks.material_at(at.x,at.z)
			if not estate_surface.is_empty():surface=estate_surface
			at.y=World.height_at(at.x,at.z)+Water.bund(at.x,at.z)+.012
			if surface!="tar":
				c.coat=1. if game.scenery.life.moisture>.48 else c.coat
				if c.coat>.5:
					grime[i]=minf(1.,grime[i]+minf(stride,.8)*.065)
					stains[i].visible=true
					stains[i].albedo_mix=grime[i]
				if bool(game.state.wet) or game.scenery.life.moisture>.48 or surface=="mud":
					throw_fan(at,side,ahead,pace,false,false)
				else:
					game.jeep.get_node("CollisionEffects").spin_dust(at,side,ahead,pace)
				if distance>.012 or Vector3(c.get("scuff",Vector3.INF)).distance_squared_to(at)>.035:
					stamp(at,ahead,stride,.68)
					c.scuff=at
			elif c.coat>.04 and distance>.012:
				at.y+=.035
				stamp(at,ahead,stride,c.coat)
		elif c.coat>.04 and float(game.state.jeep.wheels[IDS[i]].load)>80.:
			var h:=World.height_at(at.x,at.z)+Water.bund(at.x,at.z)
			at.y=h+.012
			if bank and pace>.65:throw_fan(at,side,ahead,pace,false,false)
			if distance>.012:stamp(at,ahead,stride,c.coat)
	advance_spray(dt,game.jeep.position)

func advance_spray(dt:float,vehicle_at:Vector3)->void:
	for i in range(sheets.size()-1,-1,-1):
		var fan:=sheets[i]
		fan.age+=dt
		var u:float=fan.age/fan.life
		if u>=1.:
			sheets.remove_at(i);continue
	for i in sheets.size():
		var fan:=sheets[i]
		var u:float=fan.age/fan.life
		var scale_value:=Vector3(.36+.28*u,sin(PI*u)*float(fan.height),.08+float(fan.reach)*u)
		fans.set_instance_transform(i,Transform3D(fan.axes.scaled_local(scale_value),fan.pos))
		fans.set_instance_color(i,Color(.64,.71,.64,.52*(1.-u)))
	# Compact after expiry so stale transforms never fill a live slot.
	fans.visible_instance_count=sheets.size()
	for i in range(drops.size()-1,-1,-1):
		var d:=drops[i]
		d.pos+=d.vel*dt+Vector3.DOWN*4.9*dt*dt;d.vel.y-=9.8*dt
		if d.pos.y<d.floor or d.pos.distance_squared_to(vehicle_at)>64.:
			drops.remove_at(i)
	for i in drops.size():
		var d:=drops[i]
		var basis:=Basis(Quaternion(Vector3.UP,Vector3(d.vel).normalized())).scaled_local(d.size)
		spray.set_instance_transform(i,Transform3D(basis,d.pos))
		spray.set_instance_color(i,d.color)
	spray.visible_instance_count=drops.size()

func throw_fan(at:Vector3,side:Vector3,ahead:Vector3,pace:float,wet:bool,entry:bool)->void:
	var force:=minf(3.7,.62+pace*.36+(.48 if entry else 0.))
	if wet and sheets.size()<28:
		var jet:=(side*.65-ahead*.88).normalized()
		var axis:=Vector3.UP.cross(jet).normalized()
		sheets.append({"pos":at+side*.065,"axes":Basis(axis,Vector3.UP,jet),"age":0.,"life":.24+.075*force,"height":force*.14,"reach":force*.23})
	for k in mini(144-drops.size(),ceili(2.+force*2.)):
		var pos:=at+side*rng.randf_range(.03,.13)+ahead*rng.randf_range(-.09,.09)
		var velocity:=side*force*rng.randf_range(.27,.89)-ahead*force*rng.randf_range(.08,.64)+Vector3.UP*force*rng.randf_range(.68,1.38)
		var r:=rng.randf_range(.002,.008)*minf(1.5,.76+pace*.13)
		var color:=Color(.53,.64,.60,.44).lerp(Color(.76,.81,.76,.70),rng.randf()) if wet else Color("#58412e").lerp(Color("#816342"),rng.randf())
		drops.append({"pos":pos+Vector3.UP*.04,"vel":velocity,"floor":at.y-.015,"color":color,"size":Vector3(r,r*(2.1 if wet else .75),r)})
		splash_count+=1

func ground_normal(at:Vector3)->Vector3:
	return Vector3((World.height_at(at.x-.1,at.z)+Water.bund(at.x-.1,at.z)-World.height_at(at.x+.1,at.z)-Water.bund(at.x+.1,at.z))/.2,1.,(World.height_at(at.x,at.z-.1)+Water.bund(at.x,at.z-.1)-World.height_at(at.x,at.z+.1)-Water.bund(at.x,at.z+.1))/.2).normalized()

func stamp(at:Vector3,ahead:Vector3,stride:float,coat:float)->void:
	var normal:=ground_normal(at)
	var across:=normal.cross(ahead).normalized()
	var basis:=Basis(across,normal,across.cross(normal)).scaled_local(Vector3(.21,1.,clampf(stride,.25,.65)))
	prints.set_instance_transform(next_print,Transform3D(basis,at))
	prints.set_instance_color(next_print,Color(.35,.23,.13,coat*.75))
	prints.visible_instance_count=mini(prints.instance_count,prints.visible_instance_count+1)
	next_print=(next_print+1)%prints.instance_count

func fit_stains(jeep)->void:
	var image:=Image.create(96,64,false,Image.FORMAT_RGBA8)
	var noise:=FastNoiseLite.new();noise.seed=71;noise.frequency=.08
	for y in 64:
		for x in 96:
			var u:=(x+.5)/96.;var v:=(y+.5)/64.
			var broad:=noise.get_noise_2d(x,y)
			var speck:=rng.randf()
			var pool:=smoothstep(.22,.64,broad+.4*(1.-v))
			var edge:=smoothstep(0.,.15,minf(u,1.-u))*smoothstep(0.,.08,minf(v,1.-v))
			var opacity:=edge*clampf(pool+.68*smoothstep(.89,.99,speck)*(1.-v),0.,1.)
			image.set_pixel(x,y,Color(.30+speck*.10,.21+speck*.06,.125+speck*.04,opacity))
	var texture:=ImageTexture.create_from_image(image)
	for i in 4:
		var side:=1. if i%2 else -1.
		var decal:=Decal.new()
		decal.texture_albedo=texture
		decal.size=Vector3(1.16,.32,.70)
		decal.basis=Basis(-Vector3.BACK*side,Vector3.RIGHT*side,Vector3.DOWN)
		decal.position=Vector3(side*.72,.63,-.87 if i<2 else .90)
		decal.normal_fade=.28
		decal.visible=false
		jeep.nodes.body.add_child(decal);stains.append(decal)

func splash_mesh()->ArrayMesh:
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	# An outward-curving sheet rises from the tyre and frays into thin fingers.
	for j in 12:
		for h in 3:
			for offset in [Vector2(0,0),Vector2(1,0),Vector2(0,1),Vector2(1,0),Vector2(1,1),Vector2(0,1)]:
				var u:float=(j+offset.x)/12.;var t:float=(h+offset.y)/3.
				var fringe:=.62+.38*absf(sin(u*24.9+.5))
				var edge:=sin(u*PI)
				st.set_color(Color(.7,.76,.69,(.42+.43*edge)*(1.-.54*t)))
				st.add_vertex(Vector3((u-.5)*(.65+t),edge*fringe*(sin(t*2.)+.06*t),(.2+.8*edge)*t))
	st.generate_normals()
	var mat:=StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo=true;mat.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.roughness=.26;mat.cull_mode=BaseMaterial3D.CULL_DISABLED
	st.set_material(mat)
	return st.commit()
