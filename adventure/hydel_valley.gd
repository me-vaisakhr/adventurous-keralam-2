extends RefCounted
const Terrain=preload("res://scripts/test_world.gd")
const Water=preload("res://scripts/water_depth.gd")
const OFFICE=Vector2(-4,148)
const SWITCH=Vector2(13,206.8)
const DAM=Vector2(-14,232)
var gate:MeshInstance3D
var board:Label3D
var sluice:MeshInstance3D
var pump_outlet:MeshInstance3D
var pole_points:Array[Vector2]=[]
var parents:Array[int]=[]
var pole_wires:Array=[]
var services:Array=[]
var streetlights:Array=[]
var pump_pole:=-1
var last_hit:=0
var last_jeep:=Vector2(INF,INF)
var pilot:StandardMaterial3D
var update_clock:=0.
var host
var field
var palette:Dictionary

func site(p:Vector2)->Vector3:
	return Vector3(p.x,Terrain.height_at(p.x,p.y),p.y)

static func verge_site(point:Vector2)->Vector2:
	# Search outwards so an intersection or a bend clears every adjoining road.
	for radius in range(65):
		var directions:=1 if radius==0 else 16
		for i in directions:
			var candidate:=point+Vector2.RIGHT.rotated(TAU*i/directions)*radius
			if Terrain.road_clearance(candidate.x,candidate.y)>=1.25 and Terrain.planting_space(candidate.x,candidate.y,.3) and Water.at(candidate.x,candidate.y)<.02:
				return candidate
	push_error("Unable to place electrical support near %s" % point)
	return point

func build(extension)->void:
	host=extension
	field=host.field
	palette=host._palette
	var group:Node3D=host._group("KurinjiHydelScheme")
	channel(group)
	var buildings:Array=JSON.parse_string(FileAccess.get_file_as_string("res://adventure/assets/hydel-buildings.json"))
	for preset in buildings:building(group,preset)
	var crest_x:=-28.25
	# Abutments anchor in each bank. A gated spill bay occupies the central opening.
	for side in [-1,1]:
		host._box(group,Vector3(10,5.2,2.6),Vector3(crest_x+side*6.7,7.25,229),palette.floor)
		host._visual_box(group,Vector3(10,.22,3),Vector3(crest_x+side*6.7,9.91,229),palette.lime)
	host._visual_box(group,Vector3(25,.25,1.15),Vector3(crest_x,10.6,229),palette.wood)
	gate=host._visual_box(group,Vector3(3.5,3.2,.32),Vector3(crest_x,8.2,229),palette.dark)
	for x in [crest_x-2.,crest_x+2.]:
		host._cylinder(group,Vector3(x,8.,229),Vector3(x,12.,229),.095,palette.wood)
	host._visual_box(group,Vector3(5,.26,.65),Vector3(crest_x,12.,229),palette.floor)
	var engine_floor:=site(Vector2(-22,211))
	var elbow:=engine_floor+Vector3(-6.,1.0,0)
	var turbine:=engine_floor+Vector3(-2.55,1.0,0)
	var intake_pipe:=Vector3(-25,8.8,230)
	host._cylinder(group,intake_pipe,elbow,.46,palette.dark)
	for fraction in [.24,.52,.8]:
		var pipe_at:=intake_pipe.lerp(elbow,fraction)
		var footing:=Terrain.height_at(pipe_at.x,pipe_at.z)-.18
		var pier_height:=pipe_at.y-.32-footing
		if pier_height>.12:
			host._box(group,Vector3(1.15,pier_height,.64),Vector3(pipe_at.x,footing+pier_height*.5,pipe_at.z),palette.floor)
	host._cylinder(group,elbow,turbine,.46,palette.dark)
	host._cylinder(group,turbine-Vector3.RIGHT*.36,turbine+Vector3.RIGHT*.36,.66,palette.floor)
	host._box(group,Vector3(1.7,.35,1.55),turbine-Vector3.UP*.47,palette.floor)
	host._cylinder(group,turbine+Vector3.RIGHT*.4,turbine+Vector3.RIGHT*1.55,.44,palette.dark)
	var wall_terminal:=engine_floor+Vector3(4.65,3.55,.8)
	var mast_point:=verge_site(Vector2(-10,207))
	var mast:=site(mast_point)+Vector3.UP*6.
	host._cylinder(group,site(mast_point),mast,.09,palette.wood)
	var room_terminal:=site(Vector2(13,203))+Vector3(-3.28,2.65,.7)
	pole_points.append(mast_point)
	parents.append(-1)
	pole_wires.append(cable_span(group,wall_terminal,mast))
	cable_span(group,mast,room_terminal)
	# Gauge staff, enamelled graduations, and a headwall at the field turnout.
	var staff:=site(Vector2(-22.8,233.))
	host._visual_box(group,Vector3(.28,3.8,.1),staff+Vector3.UP*.1,palette.paint)
	for i in 14:
		host._visual_box(group,Vector3(.17 if i%2==0 else .09,.035,.03),staff+Vector3(.03,i*.23-1.43,.07),palette.dark)
	var intake:Vector2=field.field_point(Vector2(-30.,19.))
	for z in [-.65,.65]:
		host._box(group,Vector3(1.8,.8,.25),Vector3(intake.x,.15,intake.y+z),palette.floor)
	sluice=host._visual_box(group,Vector3(.13,.65,1.15),Vector3(intake.x,.26,intake.y),palette.wood)
	host._cylinder(group,Vector3(intake.x,-.22,intake.y),Vector3(intake.x,1.2,intake.y),.035,palette.wire)
	var outlet:=site(Vector2(-27,209))
	host._cylinder(group,site(Vector2(-22,209))+Vector3.UP*.8,outlet+Vector3.UP*.55,.4,palette.floor)
	for z in [12.1,26.9]:
		var p:Vector2=field.field_point(Vector2(17.05,z))
		culvert(group,p,1.8)
	culvert(group,Vector2(-28.3,4.5),2.1)
	host._freestanding_sign(group,Vector2(-5,34),"ജലവൈദ്യുത നിലയത്തിലേക്ക്",false)
	host._freestanding_sign(group,DAM,"ജലസംഭരണി\nജലനിരപ്പ്",false)
	var origin:=site(OFFICE)+Vector3(-2,1.8,.25)
	host._visual_box(group,Vector3(3.5,1.4,.12),origin,palette.dark)
	board=Label3D.new()
	board.position=origin+Vector3(0,0,.08)
	board.font=preload("res://scripts/malayalam_sign.tres")
	board.font_size=32
	board.pixel_size=.0035
	group.add_child(board)
	var transformer:=site(Vector2(18,211))
	host._box(group,Vector3(3.7,.4,2.8),transformer+Vector3.UP*.2,palette.floor)
	host._box(group,Vector3(2.3,1.65,1.5),transformer+Vector3.UP*1.2,palette.dark)
	for i in 8:host._visual_box(group,Vector3(.09,1.35,1.89),transformer+Vector3(i*.27-.96,1.15,0),palette.floor)
	for i in 3:
		var foot:=transformer+Vector3(i*.68-.68,2,0)
		for k in 4:host._visual_box(group,Vector3(.21,.065,.21),foot+Vector3.UP*(k*.13),palette.wood)
	var control_exit:=site(Vector2(13,203))+Vector3(3.28,2.65,.7)
	cable_span(group,control_exit,transformer+Vector3(-.68,2.43,0))
	var previous:=Vector3.ZERO
	for planned in [Vector2(20,211),Vector2(7,192),Vector2(-4,175),Vector2(-9,157),Vector2(-16,141),Vector2(-21,123),Vector2(-23,104),Vector2(-24,85),Vector2(-23,66),Vector2(-21,48),Vector2(-20,31),Vector2(-22,18)]:
		var xz:=verge_site(planned)
		var pole:=site(xz)
		host._cylinder(group,pole,pole+Vector3.UP*6.,.095,palette.floor)
		var top:=pole+Vector3.UP*5.7
		host._visual_box(group,Vector3(1.5,.13,.15),top,palette.wood)
		var span_wires:Array=[]
		if previous==Vector3.ZERO:
			for side in [-1.,1.]:
				span_wires.append_array(cable_span(group,transformer+Vector3(side*.68,2.43,0),top+Vector3(side*.56,.12,0)))
		else:
			for offset in [-.56,.56]:
				var a:=previous+Vector3(offset,.12,0)
				var b:=top+Vector3(offset,.12,0)
				var mid:Vector3=(a+b)*.5-Vector3.UP*.35
				span_wires.append(host._cylinder(group,a,mid,.018,palette.wire))
				span_wires.append(host._cylinder(group,mid,b,.018,palette.wire))
		parents.append(pole_points.size()-1)
		pole_points.append(xz)
		pole_wires.append(span_wires)
		previous=top
	pump_pole=pole_points.size()-1
	var pump:=site(Vector2(-23,18))
	cable_span(group,previous+Vector3(0,.12,0),pump+Vector3(0,.72,0))
	host._box(group,Vector3(1.6,.76,1.15),pump+Vector3.UP*.38,palette.dark)
	host._cylinder(group,pump+Vector3.UP*.45,Vector3(-28,-.32,18),.12,palette.floor)
	# Buried pressure main emerges at the garden headwall; the standpipe empties into the channel.
	var delivery:Vector2=field.field_point(Vector2(17.05,26.65))
	var lip:=Vector3(delivery.x,.54,delivery.y)
	host._cylinder(group,lip+Vector3(1.1,-.68,0),lip+Vector3(1.1,0,0),.12,palette.floor)
	host._cylinder(group,lip+Vector3(1.1,0,0),lip,.12,palette.floor)
	var stream:=ShaderMaterial.new()
	stream.shader=preload("res://adventure/spill_water.gdshader")
	pump_outlet=host._visual_box(group,Vector3(.15,.5,.14),lip-Vector3.UP*.25,stream)
	# A fenced switchyard keeps the transformer and overhead terminations apart from the road.
	for side in [-1.,1.]:
		for k in 5:
			var post:=site(Vector2(18+side*3.6,207.+k*2.))
			host._cylinder(group,post,post+Vector3.UP*1.65,.055,palette.floor)
		for h in [.55,1.15,1.55]:
			host._cylinder(group,site(Vector2(18+side*3.6,207))+Vector3.UP*h,site(Vector2(18+side*3.6,215))+Vector3.UP*h,.02,palette.wire)
	pilot=StandardMaterial3D.new()
	pilot.emission_enabled=true
	pilot.emission=Color("#ffa951")
	host._visual_box(group,Vector3(.32,.18,.16),site(SWITCH)+Vector3(0,2.65,-1.5),pilot)
	build_house_services(group)
	build_streetlights(group)
	plant_valley_slopes()
	update_board()

func cable_span(group:Node3D,a:Vector3,b:Vector3)->Array:
	var mid:=(a+b)*.5-Vector3.UP*minf(.34,a.distance_to(b)*.035)
	return [host._cylinder(group,a,mid,.028,palette.wire),host._cylinder(group,mid,b,.028,palette.wire)]

func build_house_services(group:Node3D)->void:
	# The estate branch tees off the last pump-line pole. Subsequent rows name their parent.
	var trunk:=pole_points.size()-1
	for point in [Vector2(-19,0),Vector2(-14,-18),Vector2(3,-29),Vector2(24,-29),Vector2(46,-30),Vector2(65,-30)]:
		trunk=add_service_pole(group,point,trunk)
	var roots:=[trunk-1,trunk,trunk,trunk-1,trunk]
	var dwellings:Array=preload("res://scripts/house_layout.gd").ordered_sites(Terrain.config().houses)
	roots.append(trunk-3)
	for i in dwellings.size():
		var dwelling:=Vector2(dwellings[i][0],dwellings[i][1])
		var parent:int
		if i<roots.size():parent=roots[i]
		else:
			var best:=INF
			for k in range(pump_pole,pole_points.size()):
				var distance:=dwelling.distance_squared_to(pole_points[k])
				if distance<best:
					best=distance
					parent=k
		var destination:=dwelling+Vector2(5.,-4.)
		var start:=pole_points[parent]
		var spans:=maxi(1,ceili(start.distance_to(destination)/22.))
		for j in range(1,spans+1):
			var point:=start.lerp(destination,float(j)/spans)
			parent=add_service_pole(group,point,parent)
		var base:=site(dwelling)
		var terminal:=base+Vector3(host._source.homes[i].width*.5+.12,2.55,-1.)
		cable_span(group,site(pole_points[parent])+Vector3.UP*5.8,terminal)
		host._visual_box(group,Vector3(.21,.36,.25),terminal-Vector3.UP*.38,palette.floor)
		var home=host._source.homes[i]
		services.append({"parent":parent,"lamp":home.tube.material_override,"light":home.light,"home":home})

func add_service_pole(group:Node3D,point:Vector2,parent:int)->int:
	point=verge_site(point)
	var at:=site(point)
	host._cylinder(group,at,at+Vector3.UP*6.,.09,palette.wood)
	host._visual_box(group,Vector3(1.34,.12,.16),at+Vector3.UP*5.68,palette.wood)
	var wires:Array=[]
	for offset in [-.49,.49]:
		var lift:=Vector3(offset,5.8,0)
		wires.append_array(cable_span(group,site(pole_points[parent])+lift,at+lift))
	parents.append(parent)
	pole_points.append(point)
	pole_wires.append(wires)
	return pole_points.size()-1

func build_streetlights(group:Node3D)->void:
	# Road centre points at the depot, village junctions and bends on the hydel road.
	var places:=[Vector2(-25,0),Vector2(35,0),Vector2(70,-11),Vector2(90,20),Vector2(114,51),Vector2(100,-12),Vector2(75,42),Vector2(65,70),Vector2(-10,28),Vector2(-13,67),Vector2(-15,127),Vector2(-8,153),Vector2(4,204)]
	for place:Vector2 in places:
		var nearest:=-1
		var best:=13.
		for i in range(1,pole_points.size()):
			var p:=pole_points[i]
			var distance:=p.distance_to(place)
			if distance>=best or Terrain.road_clearance(p.x,p.y)>8.0:continue
			if streetlights.any(func(l):return p.distance_to(pole_points[l.pole])<24.):continue
			nearest=i
			best=distance
		if nearest>=0:
			add_streetlight(group,nearest,place,place in [Vector2(-25,0),Vector2(35,0),Vector2(70,-11),Vector2(-13,67)])

func add_streetlight(group:Node3D,pole:int,road:Vector2,tube:bool)->void:
	var point:=pole_points[pole]
	var toward:=(road-point).normalized()
	var arm:=Vector3(toward.x,0,toward.y)
	var mount:=site(point)+Vector3.UP*4.55
	var tip:=mount+arm*1.55+Vector3.UP*.22
	host._cylinder(group,mount,tip,.034,palette.wire)
	host._cylinder(group,mount-Vector3.UP*.36,mount.lerp(tip,.62),.024,palette.wire)
	host._cylinder(group,site(point)+Vector3(.49,5.8,0),mount,.013,palette.dark)
	var glass:=StandardMaterial3D.new()
	glass.albedo_color=Color("#c7c0a9")
	glass.emission=Color("#fff2cf") if tube else Color("#ffbd75")
	glass.emission_energy_multiplier=2.2
	if tube:
		var side:=Vector3(-arm.z,0,arm.x)
		var body:MeshInstance3D=host._visual_box(group,Vector3(1.25,.11,.25),tip,palette.lime)
		body.rotation.y=-atan2(side.z,side.x)
		var middle:=tip-Vector3.UP*.085
		host._cylinder(group,middle-side*.55,middle+side*.55,.036,glass)
	else:
		var shade:=CylinderMesh.new()
		shade.top_radius=.075
		shade.bottom_radius=.28
		shade.height=.18
		shade.radial_segments=16
		host._adopt(host._source.mesh_node(shade,palette.dark,tip),group)
		var bulb:=SphereMesh.new()
		bulb.radius=.084
		bulb.height=.21
		bulb.radial_segments=12
		bulb.rings=6
		host._adopt(host._source.mesh_node(bulb,glass,tip-Vector3.UP*.13),group)
	var light:=OmniLight3D.new()
	light.light_color=glass.emission
	light.light_energy=1.8 if tube else 1.35
	light.omni_range=12. if tube else 9.
	light.omni_attenuation=1.1
	light.shadow_enabled=false
	light.distance_fade_enabled=true
	light.distance_fade_begin=38.
	light.distance_fade_length=15.
	group.add_child(light)
	light.position=tip-Vector3.UP*.22
	streetlights.append({"pole":pole,"glass":glass,"light":light})

func refresh_streetlights(life)->void:
	var hour:=fposmod(life.days*24.+16.,24.)
	var on_duty:bool=(hour>=17.5 or hour<6.) and life.feeder_on and life.output_kw>0.
	for lamp in streetlights:
		var lit:=on_duty and line_connected(lamp.pole)
		lamp.glass.emission_enabled=lit
		lamp.light.visible=lit

func line_connected(index:int)->bool:
	var faults:Dictionary=field.scenery.life.line_faults
	while index>=0:
		if faults.has(str(index)):return false
		index=parents[index]
	return true

func check_pole_impacts(state:Dictionary)->void:
	var car:Dictionary=state.get("jeep",{})
	if not car.is_empty():
		var centre:=Vector2(car.x,car.z)
		if centre!=last_jeep:
			last_jeep=centre
			var forward:=Vector2(cos(car.heading),-sin(car.heading))
			for home in host._source.homes.values():
				if home.kind=="hut":
					for offset in [-1.2,0.,1.2]:
						home.yard.strike_boundary(home,centre+forward*float(offset),1.12,10.)
	var hits:Array=state.get("impacts",[])
	if hits.is_empty():hits=[state.get("impact",{})]
	for hit in hits:
		var id:=int(hit.get("id",0))
		if id<=last_hit:continue
		last_hit=id
		if hit.get("kind")=="wall" and float(hit.get("speed",0.))>=3.:
			for home in host._source.homes.values():
				home.wall_hit(hit)
				if home.kind!="hut":home.yard.strike_boundary(home,Vector2(hit.x,hit.z),1.2,float(hit.speed))
		if hit.get("kind","") not in ["tree","post"] or float(hit.get("speed",0.))<6.:continue
		var contact:=Vector2(hit.x,hit.z)
		for i in pole_points.size():
			if contact.distance_to(pole_points[i])<1.0:
				field.scenery.life.line_faults[str(i)]=true
				update_board()
				break

func plant_valley_slopes()->void:
	var scatter:=RandomNumberGenerator.new()
	scatter.seed=1980
	var compounds:=[Rect2(-47,199,72,41),Rect2(-12,136,17,18)]
	for i in 130:
		var p:=Vector2(scatter.randf_range(-70.,85.),scatter.randf_range(125.,319.))
		if Water.at(p.x,p.y)>.01 or Terrain.road_clearance(p.x,p.y)<3.5:
			continue
		if compounds[0].has_point(p) or compounds[1].has_point(p):
			continue
		if i%2==0:
			host._source.make_palm(site(p),scatter.randf_range(8.,13.))
		else:
			host._source.make_tree(site(p),scatter.randf_range(5.4,11.8))

	var shrubs:Array[Transform3D]=[]
	var shrub:Mesh=host._source.plant_mesh("chembarathi")
	var bounds:Array=Terrain.config().bounds
	for hill in Terrain.config().hills:
		if hill[3]<5.:continue
		var centre:=Vector2(hill[0],hill[1])
		for patch in ceili(float(hill[2])*.52):
			var anchor:=centre+Vector2.RIGHT.rotated(scatter.randf()*TAU)*sqrt(scatter.randf())*float(hill[2])*.94
			for j in 7:
				var p:=anchor+Vector2(scatter.randf_range(-4.,4.),scatter.randf_range(-4.,4.))
				if p.x<bounds[0]+2 or p.x>bounds[1]-2 or p.y>bounds[3]-2:continue
				if compounds[0].has_point(p) or compounds[1].has_point(p) or Water.at(p.x,p.y)>.01 or Terrain.road_clearance(p.x,p.y)<3.5:continue
				if j==0:host._source.make_tree(site(p),scatter.randf_range(5.2,10.8))
				else:
					var size:=scatter.randf_range(.55,1.55)/shrub.get_aabb().size.y
					shrubs.append(Transform3D(Basis(Vector3.UP,scatter.randf()*TAU).scaled(Vector3.ONE*size),site(p)))
	var colours:Array[Color]=[]
	host._source.ground_patches(shrub,null,shrubs,colours,105.)

func culvert(group:Node3D,p:Vector2,width:float)->void:
	var base:=site(p)
	base.y=0.
	for side in [-1.,1.]:
		host._box(group,Vector3(.32,1.1,1.9),base+Vector3(side*width*.5,.18,0),palette.floor)
	host._box(group,Vector3(width+.48,.26,2.),base+Vector3.UP*.81,palette.floor)

func building(group:Node3D,b:Dictionary)->void:
	var base:=site(Vector2(b.x,b.z))
	var w:=float(b.width)
	var d:=float(b.depth)
	var h:=float(b.height)
	var porch:=float(b.veranda)
	host._box(group,Vector3(w+.5,.55,d+porch+.5),base+Vector3(0,.13,porch*.5),palette.laterite)
	var front:=base+Vector3(0,0,d*.5)
	var sill:=1.22
	var head:=minf(h-.52,2.66)
	var openings:Array=[]
	for i in int(b.windows):
		var wx:=(-1. if i%2==0 else 1.)*(1.58+floori(i/2.)*1.52)
		openings.append([wx-.48,wx+.48,sill,head])
	openings.append([-.72,.72,.40,2.52])
	openings.sort_custom(func(a,c):return a[0]<c[0])
	var cursor:=-w*.5
	for opening in openings:
		var left:=float(opening[0])
		var right:=float(opening[1])
		host._box(group,Vector3(left-cursor,h,.22),front+Vector3((left+cursor)*.5,h*.5,0),palette.lime)
		var bottom:=float(opening[2])
		var top:=float(opening[3])
		if bottom>sill-.01:
			host._box(group,Vector3(right-left,bottom,.22),front+Vector3((left+right)*.5,bottom*.5,0),palette.lime)
			host._visual_box(group,Vector3(right-left+.18,.09,.36),front+Vector3((left+right)*.5,bottom,0),palette.floor)
			for j in 4:
				var bar_x:=lerpf(left,right,(j+.5)/4.)
				host._visual_box(group,Vector3(.035,top-bottom,.035),front+Vector3(bar_x,(top+bottom)*.5,0),palette.dark)
		host._box(group,Vector3(right-left,h-top,.22),front+Vector3((left+right)*.5,(h+top)*.5,0),palette.lime)
		cursor=right
	host._box(group,Vector3(w*.5-cursor,h,.22),front+Vector3((w*.5+cursor)*.5,h*.5,0),palette.lime)
	for side in [-1.,1.]:
		host._box(group,Vector3(.22,h,d),base+Vector3(side*w*.5,h*.5,0),palette.lime)
	host._box(group,Vector3(w,h,.22),base+Vector3(0,h*.5,-d*.5),palette.lime)
	host._box(group,Vector3(.09,2.07,1.34),front+Vector3(-.67,1.44,-.69),palette.wood)
	host._source.entry_ramp(front+Vector3(0,.405,porch+.245),1.,palette.floor)
	if b.roof=="terrace":
		host._source.rain_shelter(base+Vector3.UP*h,Vector2(w+.45,d+.45))
		host._box(group,Vector3(2.1,1.65,.45),base+Vector3(-1.45,1.23,-d*.5+.4),palette.dark)
		for k in 3:
			host._visual_box(group,Vector3(.38,.28,.045),base+Vector3(-2.1+k*.64,1.64,-d*.5+.65),palette.paint)
	elif porch>1.:
		host._bench(group,base+Vector3(-1.8,.405,-.52),true)
	var ridge:=base+Vector3(0,h+(d+porch)*.17,porch*.5)
	if b.roof=="tile-gable":
		host._tiled_roof(group,ridge,w+.9,d+porch+.9,.34)
		host._gable_fill(group,ridge,w,h+base.y,.34)
	else:host._box(group,Vector3(w+.9,.25,d+porch+.9),base+Vector3(0,h,porch*.5),palette.floor)
	if porch>0.:
		for side in [-1.,1.]:
			var post:=base+Vector3(side*(w*.5-.2),.4,d*.5+porch-.25)
			host._cylinder(group,post,post+Vector3.UP*(h-.45),.085,palette.wood)
	var sign_at:=base+Vector3(0,h-.28,d*.5+.17)
	host._visual_box(group,Vector3(w*.72,.54,.10),sign_at,palette.dark)
	host._label(group,b.board,sign_at+Vector3.BACK*.065,false,.0027)

func channel(group:Node3D)->void:
	var data:Array=JSON.parse_string(FileAccess.get_file_as_string("res://assets/water-sections.json"))
	var profile:Dictionary=data[0]
	var mesh:=SurfaceTool.new()
	mesh.begin(Mesh.PRIMITIVE_TRIANGLES)
	for z in range(118,321):
		for c in [Vector2(0,0),Vector2(0,1),Vector2(1,0),Vector2(1,0),Vector2(0,1),Vector2(1,1)]:
			var row:Array=profile.sections[roundi((z+c.y-profile.start)/profile.step)]
			var x:=lerpf(row[0],row[1],c.x)
			mesh.set_uv(Vector2(c.x,1.-c.x)*float(row[1]-row[0]))
			mesh.set_uv2(Vector2(float(row[2]),0))
			mesh.add_vertex(Vector3(x,Terrain.valley_grade(z+c.y)+.002,z+c.y))
	mesh.generate_normals()
	var node:MeshInstance3D=host._source.mesh_node(mesh.commit(),field.channel_material)
	node.reparent(group)
	node.layers=2
	node.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

func nearby(p:Vector3)->Dictionary:
	var at:=Vector2(p.x,p.z)
	for key in field.scenery.life.line_faults:
		if int(key)>=0 and int(key)<pole_points.size() and at.distance_to(pole_points[int(key)])<2.6:return {"id":"repair-feeder","label":"Restore damaged pole connection"}
	if at.distance_to(OFFICE)<3.:return {"id":"irrigation-release","label":"Set field release","hint":"Cycle scheduled, open and closed"}
	if at.distance_to(SWITCH)<3.:return {"id":"station-switch","label":"Operate village feeder","hint":"Connect or isolate the pump supply"}
	if at.distance_to(DAM)<4.:return {"id":"reservoir-gauge","label":"Read reservoir gauge"}
	return {}

func operate(id:String,at:Vector3=Vector3.ZERO)->String:
	var life=field.scenery.life
	if id=="repair-feeder":
		for key in life.line_faults.keys():
			if Vector2(at.x,at.z).distance_to(pole_points[int(key)])<2.6:
				life.line_faults.erase(key)
				break
	if id=="irrigation-release":life.release_mode=(life.release_mode+1)%3
	if id=="station-switch":life.feeder_on=not life.feeder_on
	update_board()
	if id=="repair-feeder":return "Pole connection restored."
	return board.text.replace("\n"," · ")

func update_board()->void:
	var life=field.scenery.life
	life.pump_connected=line_connected(pump_pole)
	refresh_streetlights(life)
	for service in services:
		service.home.powered=life.feeder_on and life.output_kw>0. and line_connected(service.parent)
		service.home.refresh()
	for i in pole_wires.size():
		for wire in pole_wires[i]:wire.visible=not life.line_faults.has(str(i))
	board.text="ജലനില രേഖ\nസംഭരണം %d%%   %s\nഉത്പാദനം %.1f kW   വിതരണം %s"%[roundi(100.*life.storage/24000.),["ക്രമത്തിൽ","തുറന്നു","അടച്ചു"][life.release_mode],life.output_kw,"ഉണ്ട്" if life.feeder_on else "ഇല്ല"]
	gate.position.y=8.2+minf(1.,life.spill_flow/.22)
	sluice.position.y=.26+life.release_flow*5.
	pump_outlet.visible=life.pump_flow>.0001
	pilot.emission_energy_multiplier=2. if life.feeder_on and life.output_kw>0. else 0.
