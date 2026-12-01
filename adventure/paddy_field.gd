extends Node3D
const Calendar=preload("res://adventure/paddy_calendar.gd")
const Hill=preload("res://adventure/rice_hill.gd")
const SIZE:=Vector2(9.9,6.38)
const LONG_SIZE:=Vector2(9.5,104.)
const LONG_START:=Vector2(-30.,14.)
const FEEDER:=4
var long_meshes:Array[Mesh]=[]
var distant_rice:Array[Mesh]=[]
var plots:Array[Dictionary]=[]
var meshes:Array[Mesh]=[]
var scenery:Node3D
var timer:=0.
const SHEAF_SIZE:=5
const CUT_REACH:=.85
var straw:Mesh
var sheaf_batch:MultiMeshInstance3D
var nearby_hills:Dictionary={}
var water_materials:Array[ShaderMaterial]=[]
var rings:=PackedVector4Array()
const WAKE_LIFETIME:=6.5
const WAKE_CAPACITY:=48
var ring_count:=0
var rings_dirty:=false
var ring_slot:=0
var channel_material:ShaderMaterial
var spill_sheet:MeshInstance3D
var water_clock:=0.
var ring_end:=-1.

# A single coordinate map keeps adjoining banks, rice and shorelines registered.
static func field_point(p:Vector2)->Vector2:
	if p.x < -24.:
		# Keep the inlet true to the wheel while letting the long bunds meander.
		var offset:=sin((p.y-19.)*.061)*.47+sin((p.y-19.)*.153)*.14
		return p+Vector2(offset, .25*sin((p.x+30.)*.31))
	return p+Vector2(.50*sin(p.y*.43+p.x*.12)+.19*sin(p.y*1.1)+.075*(p.y-19.),
		.58*sin(p.x*.34+p.y*.13)+.23*cos(p.x*.82)+.055*(p.x-6.))

func floor_mesh(center:Vector2,extent:Vector2)->Mesh:
	var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var nx:=ceili(extent.x/.75);var nz:=ceili(extent.y/.75)
	for x in nx:
		for z in nz:
			for corner in [Vector2(0,0),Vector2(1,0),Vector2(0,1),Vector2(1,0),Vector2(1,1),Vector2(0,1)]:
				var uv:Vector2=(Vector2(x,z)+corner)/Vector2(nx,nz)
				var pos:=field_point(center+(uv-Vector2(.5,.5))*extent)
				st.set_uv(Vector2(uv.x,1.-uv.x)*extent.x)
				st.set_uv2(Vector2(uv.y,1.-uv.y)*extent.y)
				st.add_vertex(Vector3(pos.x,0,pos.y))
	st.generate_normals()
	return st.commit()

func make_banks()->void:
	var bank:=SurfaceTool.new();bank.begin(Mesh.PRIMITIVE_TRIANGLES)
	var shore:=SurfaceTool.new();shore.begin(Mesh.PRIMITIVE_TRIANGLES)
	var tufts:Array[Transform3D]=[]
	trace_bunds(bank,shore,tufts)
	bank.generate_normals()
	var mesh:=bank.commit()
	var earth:=ShaderMaterial.new();earth.shader=preload("res://adventure/bund_earth.gdshader")
	var bank_node:MeshInstance3D=scenery.mesh_node(mesh,earth);bank_node.reparent(self)
	if not preload("res://scripts/water_depth.gd").active:bank_node.create_trimesh_collision()
	# The continuous terrain heightfield carries the sloping waterline.
	# A second, open triangle strip would snag capsules climbing from below.
	shore.generate_normals()
	var shore_node:MeshInstance3D=scenery.mesh_node(shore.commit(),earth)
	shore_node.reparent(self)
	var seedlings:MultiMeshInstance3D=scenery.instances(scenery.plant_mesh("ground-cover"),null,tufts)
	seedlings.reparent(self)
	var bed:=ShaderMaterial.new()
	bed.shader=preload("res://adventure/paddy_bed.gdshader")
	bed.set_shader_parameter("channel",true)
	var water:=ShaderMaterial.new()
	water.shader=preload("res://adventure/paddy_water.gdshader")
	water.set_shader_parameter("channel",true)
	water_materials.append(water)
	channel_material=water
	make_channel("GardenCanal",floor_mesh(Vector2(17.05,19.5),Vector2(1.05,14.9)),bed,water)
	make_channel("SupplyCanal",floor_mesh(Vector2(-28.275,66.),Vector2(3.45,104.)),bed,water)
	make_channel("IrrigationPond",pond_mesh(),bed,water)
	# The supply canal overtops the existing low inlet on its western bank.
	var spill_mesh:=PlaneMesh.new()
	spill_mesh.size=Vector2(1.25,.72)
	var spill_mat:=ShaderMaterial.new()
	spill_mat.shader=preload("res://adventure/spill_water.gdshader")
	spill_mesh.material=spill_mat
	var inlet:=field_point(Vector2(-30.,19.))
	spill_sheet=MeshInstance3D.new()
	spill_sheet.mesh=spill_mesh
	spill_sheet.position=Vector3(inlet.x,0.,inlet.y)
	spill_sheet.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(spill_sheet)
	spill_sheet.hide()
	# Capture the pump, trees and bunds for rays that miss the screen.
	var probe:=ReflectionProbe.new()
	probe.name="IrrigationReflection"
	probe.position=Vector3(-29.,2.8,18.)
	probe.size=Vector3(96.,32.,215.)
	probe.box_projection=true
	probe.max_distance=115.
	probe.intensity=.72
	probe.cull_mask=1
	probe.reflection_mask=2
	probe.ambient_mode=ReflectionProbe.AMBIENT_DISABLED
	add_child(probe)

func trace_bunds(bank:SurfaceTool,shore:SurfaceTool,tufts:Array[Transform3D])->void:
	for z in [12.5,19.5,26.5]:ridge(bank,Vector2(-4.75,z),Vector2(16.25,z),false,tufts)
	for x in [-4.75,5.75,16.25]:ridge(shore if x==16.25 else bank,Vector2(x,12.5),Vector2(x,26.5),true,tufts)
	for i in 5:
		var x:=LONG_START.x-i*LONG_SIZE.x
		ridge(shore if i==0 else bank,Vector2(x,14.),Vector2(x,118.),true,tufts)
	for z in [14.,118.]:
		ridge(bank,Vector2(-68.,z),Vector2(-30.,z),false,tufts)
	ridge(shore,Vector2(-26.55,14.),Vector2(-26.55,118.),false,tufts)
	
	for i in 32:
		var t0:=float(i)/32.
		var t1:=float(i+1)/32.
		for side in [-1.,1.]:
			ridge(shore,pond_edge(t0,side),pond_edge(t1,side),false,tufts)

func make_channel(label:String,mesh:Mesh,bed:Material,water:Material)->void:
	var arrays:=mesh.surface_get_arrays(0)
	var points:PackedVector3Array=arrays[Mesh.ARRAY_VERTEX]
	var depths:=PackedVector2Array()
	depths.resize(points.size())
	for i in points.size():
		depths[i]=Vector2(preload("res://scripts/water_depth.gd").at(points[i].x,points[i].z),0.)
	arrays[Mesh.ARRAY_TEX_UV2]=depths
	var section_mesh:=ArrayMesh.new()
	section_mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
	var floor_node:MeshInstance3D=scenery.mesh_node(section_mesh,bed,Vector3.UP*.002)
	floor_node.reparent(self)
	var surface:MeshInstance3D=scenery.mesh_node(section_mesh,water,Vector3.UP*.002)
	surface.reparent(self)
	surface.name=label
	surface.layers=2
	surface.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

func pond_edge(t:float,side:float)->Vector2:
	var mid:=-28.275-1.65*sin(t*PI)
	var half_width:=1.725*t+4.8*sin(t*PI)
	return Vector2(mid+side*half_width,lerpf(4.,14.,t))

func pond_mesh()->Mesh:
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 32:
		for x in 5:
			for corner:Vector2 in [Vector2(0,0),Vector2(1,0),Vector2(0,1),Vector2(1,0),Vector2(1,1),Vector2(0,1)]:
				var t:=(i+corner.y)/32.
				var u:=(x+corner.x)/5.
				var left:=pond_edge(t,-1.)
				var right:=pond_edge(t,1.)
				var point:=field_point(left.lerp(right,u))
				st.set_uv(Vector2(u,1.-u)*left.distance_to(right))
				st.add_vertex(Vector3(point.x,0.,point.y))
	st.generate_normals()
	return st.commit()

func ridge(st:SurfaceTool,a:Vector2,b:Vector2,notched:bool,tufts:Array[Transform3D])->void:
	var n:=ceili(a.distance_to(b)/.28)
	var previous:Array[Vector3]=[]
	var tones:=[Color("#705137"),Color("#735239"),Color("#777347"),Color("#687040"),Color("#846444"),Color("#604832")]
	for j in n+1:
		var at:=a.lerp(b,float(j)/n)
		var pos:=field_point(at)
		var along:=(field_point(at+(b-a).normalized()*.1)-pos).normalized()
		var side:=Vector2(-along.y,along.x)
		var split:=smoothstep(.12,.62,minf(absf(at.y-15.45),absf(at.y-22.8))) if notched else 1.
		if notched and at.x<-24.:
			var inlet_z:=19. if absf(at.x+30.)<.1 else (103. if roundi((-30.-at.x)/LONG_SIZE.x)%2 else 28.)
			split=smoothstep(.26,.9,absf(at.y-inlet_z)) if at.x>-67. else 1.
		var top:=(.19+.032*sin(pos.x*2.+pos.y*1.4))*split
		var wide:=1.+.15*sin(pos.x*2.13-pos.y*.92)
		var row:Array[Vector3]=[]
		for k in 6:
			var p:=pos+side*float([-.46,-.30,-.11,.09,.30,.46][k])*wide
			# Sink the wet-side toe into the same one-metre triangles as the
			# walkable terrain. A horizontal lip here catches an uphill capsule.
			var cell:=p.floor()
			var f:=p-cell
			var depth=preload("res://scripts/water_depth.gd")
			var h10:float=-depth.at(cell.x+1.,cell.y)
			var h01:float=-depth.at(cell.x,cell.y+1.)
			var ground:float
			if f.x+f.y<=1.:
				ground=-depth.at(cell.x,cell.y)*(1.-f.x-f.y)+h10*f.x+h01*f.y
			else:
				ground=-depth.at(cell.x+1.,cell.y+1.)*(f.x+f.y-1.)+h10*(1.-f.y)+h01*(1.-f.x)
			var crest:=top*float([0.,.56,.98,1.,.48,0.][k])*smoothstep(-.18,0.,ground)
			row.append(Vector3(p.x,ground-.035+crest,p.y))
		if j>0:
			for k in 5:
				for pair in [[previous,k],[row,k],[previous,k+1],[row,k],[row,k+1],[previous,k+1]]:
					st.set_color(tones[pair[1]].darkened(.06*(.5+.5*sin(pos.x*5.+pos.y*3.))))
					st.add_vertex(pair[0][pair[1]])
		# Close the cut ends and bury the outside faces below the terrain.
		# This also seals corners where two curved ridge segments meet obliquely.
		if j==0 or j==n:
			for k in 5:
				earth_face(st,row[k],row[k+1],tones[k])
		if j>0:
			earth_face(st,previous[0],row[0],tones[0])
			earth_face(st,row[5],previous[5],tones[5])
		if j%3==1 and split>.85:
			var scale_value:=.15+.13*absf(sin(pos.x*7.+pos.y))
			tufts.append(Transform3D(Basis(Vector3.UP,float(j)).scaled(Vector3.ONE*scale_value),row[2]))
		previous=row

func earth_face(st:SurfaceTool,a:Vector3,b:Vector3,tone:Color)->void:
	var bottom_a:=a-Vector3.UP*.42
	var bottom_b:=b-Vector3.UP*.42
	for vertex in [a,b,bottom_a,b,bottom_b,bottom_a]:
		st.set_color(tone)
		st.add_vertex(vertex)

func grid(center:Vector2,extent:Vector2,spacing:float,seed_value:int,transforms:Array[Transform3D]=[],clear_outlet:=false)->MultiMeshInstance3D:
	var rng:=RandomNumberGenerator.new();rng.seed=seed_value
	for x in floori(extent.x/spacing):
		for z in floori(extent.y/spacing):
			var pos:=center-extent*.5+Vector2((x+.5)*spacing+rng.randf_range(-.022,.022),(z+.5)*spacing+rng.randf_range(-.022,.022))
			# Leave an open receiving pocket under the delivery flume. Compress the
			# adjoining rows gradually so every saved hill keeps its original index.
			if clear_outlet:
				var outlet_width:=1.-smoothstep(.43,1.05,absf(pos.y-19.))
				pos.x-=1.48*outlet_width*smoothstep(-35.,-30.45,pos.x)
			pos=field_point(pos)
			var scale_value:=rng.randf_range(.84,1.08)
			transforms.append(Transform3D(Basis(Vector3.UP,rng.randf()*TAU).scaled(Vector3.ONE*scale_value),Vector3(pos.x,.032,pos.y)))
	var batch:MultiMeshInstance3D=scenery.instances(meshes[0],null,transforms)
	batch.reparent(self)
	batch.visibility_range_end=190. if center.x<-24. else 85.
	batch.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return batch

func configure(source:Node3D)->void:
	scenery=source
	straw=Hill.sheaf()
	for stage in 7:meshes.append(Hill.build(stage))
	for stage in 7:
		long_meshes.append(long_rice_mesh(stage))
		distant_rice.append(long_rice_mesh(stage,true))
	for i in 8:
		var center:=Vector2(.5+(i%2)*10.5,16.+floori(i/2.)*7.)
		var long_field:=i>=FEEDER
		var extent:=Vector2(10.5,7.)
		if long_field:
			center=Vector2(-30.-(i-FEEDER+.5)*LONG_SIZE.x,66.)
			extent=LONG_SIZE
		var bed:=ShaderMaterial.new();bed.shader=preload("res://adventure/paddy_bed.gdshader")
		var plane:=floor_mesh(center,extent)
		var floor_node:MeshInstance3D=scenery.mesh_node(plane,bed,Vector3(0,.021,0))
		floor_node.reparent(self)
		var water:=ShaderMaterial.new()
		water.shader=preload("res://adventure/paddy_water.gdshader")
		water_materials.append(water)
		var surface:MeshInstance3D=scenery.mesh_node(plane,water,Vector3.UP*.021)
		surface.reparent(self)
		surface.layers=2
		surface.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var mat:=ShaderMaterial.new();mat.shader=preload("res://adventure/rice.gdshader")
		var roots:Array[Transform3D]=[]
		var planted_extent:=extent-Vector2(.86,.9)
		var hills:=grid(center,planted_extent,.38 if long_field else .24,800+i,roots,i==FEEDER)
		for hill in roots.size():
			var base:=roots[hill].origin
			var cell:=Vector2i(floori(base.x),floori(base.z))
			if not nearby_hills.has(cell):nearby_hills[cell]=[]
			nearby_hills[cell].append(Vector2i(i,hill))
		var empty:Array[Transform3D]=[]
		var stubble:MultiMeshInstance3D=scenery.instances(long_meshes[6] if long_field else meshes[6],mat,empty)
		stubble.reparent(self)
		var nursery:=grid(center+Vector2(-3.7,-1.9),Vector2(1.8,1.45),.083,130+i)
		hills.material_override=mat;nursery.material_override=mat
		var stacks:Array[Transform3D]=[]
		for k in 8:
			var yaw:=k*2.40
			var on_bank:=field_point(Vector2(center.x-2.+.6*floori(k/4.)+.12*cos(yaw),center.y-extent.y*.5+.04+.12*sin(yaw)))
			stacks.append(Transform3D(Basis(Vector3.UP,yaw)*Basis(Vector3.FORWARD,.29),Vector3(on_bank.x,.44,on_bank.y)))
		var bundles:MultiMeshInstance3D=scenery.instances(straw,null,stacks)
		bundles.reparent(self)
		plots.append({"extent":extent,"center":center,"bed":bed,"water":water,"surface":surface,"hills":hills,"nursery":nursery,"bundles":bundles,"material":mat,"stage":-1,"roots":roots,"stubble":stubble,"rendered_cuts":-1})
	var empty_sheaves:Array[Transform3D]=[]
	sheaf_batch=scenery.instances(straw,null,empty_sheaves)
	sheaf_batch.reparent(self)
	make_banks()
	refresh()

# Ring slots encode world X/Z, impact time and amplitude.
func disturb_water(point:Vector3,strength:float)->void:
	if strength<=0.:return
	var local:=field_coordinates(Vector2(point.x,point.z))
	var pond_t:=inverse_lerp(4.,14.,local.y)
	var upstream:=point.z>=118. and is_finite(waterline(point))
	var inside:=upstream or pond_t>=0. and pond_t<=1. and local.x>=pond_edge(pond_t,-1.).x and local.x<=pond_edge(pond_t,1.).x
	inside = inside or Rect2(-30.,14.,3.45,104.).has_point(local) or Rect2(16.525,12.05,1.05,14.9).has_point(local)
	if not inside:
		var i:=nearest(point)
		if i<0 or scenery.life.paddy_depth[i]<.002:return
		var delta:Vector2=(local-Vector2(plots[i].center)).abs()
		if delta.x>plots[i].extent.x*.5 or delta.y>plots[i].extent.y*.5:return
	if rings.is_empty():rings.resize(WAKE_CAPACITY)
	rings[ring_slot]=Vector4(point.x,point.z,water_clock,clampf(strength,0.,1.5))
	ring_slot=(ring_slot+1)%rings.size()
	ring_count=mini(WAKE_CAPACITY,ring_count+1)
	ring_end=water_clock+WAKE_LIFETIME
	rings_dirty=true

func _process(dt:float)->void:
	if ring_count>0 and water_clock>ring_end:
		ring_count=0;ring_slot=0
		for mat in water_materials:mat.set_shader_parameter("ring_count",0)
	if rings_dirty:
		for mat in water_materials:
			mat.set_shader_parameter("rings",rings)
			mat.set_shader_parameter("ring_count",ring_count)
		rings_dirty=false
	var with_rings:=water_clock<=ring_end
	water_clock+=dt
	if with_rings:
		for mat in water_materials:mat.set_shader_parameter("ring_time",water_clock)
	timer+=dt
	if timer>=.45:
		timer=0.
		refresh()

func refresh()->void:
	var life=scenery.life
	if sheaf_batch.multimesh.instance_count!=life.paddy_sheaves.size():show_sheaves()
	var day:float=life.days
	if life.paddy_day<0. or day<life.paddy_day:
		life.paddy_day=day
		for i in plots.size():life.paddy_depth[i]=Calendar.sample(day,i).water
	# Integrate jumps through the same wetting/draining path as ordinary playback.
	while day-life.paddy_day>.0001:
		var step:=minf(.25,day-life.paddy_day)
		var spill:=0.
		for i in plots.size():
			if i==FEEDER:spill=0.
			var crop:=Calendar.sample(life.paddy_day+step,i,life.paddy_cut[i])
			var target:float=crop.water
			var depth:float=life.paddy_depth[i]
			var incoming:=spill
			if target>0. and i<FEEDER:incoming+=minf(maxf(0.,target-depth)+.007*step,.12*step)
			depth=maxf(0.,depth+incoming-.007*step)
			spill=minf(maxf(0.,depth-target),step*.14)
			life.paddy_depth[i]=minf(.29,depth-spill)
			life.paddy_saturation[i]=move_toward(life.paddy_saturation[i],1. if depth>.005 else .16,step*(.8 if depth>.005 else .085))
			if scenery.wet and crop.stage in [4,5]:life.paddy_lodged[i]=minf(.9,life.paddy_lodged[i]+.24*step)
			elif crop.stage<3 or crop.stage>=6:life.paddy_lodged[i]=0.
		life.paddy_day+=step
	for i in plots.size():
		var plot:=plots[i]
		var crop:=Calendar.sample(day,i,life.paddy_cut[i])
		var stage:int=crop.stage
		if life.paddy_harvest_cycles[i]!=crop.cycle:
			life.paddy_harvest_cycles[i]=crop.cycle
			life.paddy_harvested[i]={}
		var cuts:Dictionary=life.paddy_harvested[i]
		var cut_count:=cuts.size() if stage==5 else 0
		if cut_count!=plot.rendered_cuts:
			show_cuts(plot,cuts if stage==5 else {})
			plot.rendered_cuts=cut_count
		if stage!=plot.stage:
			plot.stage=stage
			plot.nursery.visible=stage==0 and (i==0 or i>=FEEDER)
			plot.hills.visible=stage>=1 and stage<=6
			if plot.hills.visible:plot.hills.multimesh.mesh=long_meshes[stage]
			plot.bundles.visible=stage==6 and cuts.size()<plot.roots.size()
		# Keep the individual grain and leaf geometry where it is visible.
		if plot.hills.visible:
			var camera:=get_viewport().get_camera_3d()
			if camera:
				var p:=Vector2(camera.global_position.x,camera.global_position.z)
				var outside:=((p-Vector2(plot.center)).abs()-Vector2(plot.extent)*.5).max(Vector2.ZERO)
				var detailed:bool=plot.hills.multimesh.mesh==meshes[stage]
				var limit:=9. if detailed else 7.
				var far_limit:=30. if plot.hills.multimesh.mesh==distant_rice[stage] else 36.
				var desired:=distant_rice[stage] if outside.length_squared()>far_limit*far_limit else long_meshes[stage]
				if i<FEEDER and outside.length_squared()<limit*limit:desired=meshes[stage]
				if plot.hills.multimesh.mesh!=desired:plot.hills.multimesh.mesh=desired
		plot.surface.visible=life.paddy_depth[i]>.0003
		plot.water.set_shader_parameter("water",life.paddy_depth[i])
		plot.bed.set_shader_parameter("soaked",life.paddy_saturation[i])
		var h:=.05+.20*float(crop.age)/25. if stage==0 else .22+.68*pow(clampf((float(crop.age)-35.)/60.,0.,1.),.8)
		var nominal:float=[.13,.22,.57,.80,.88,.88,.14,1.][stage]
		plot.material.set_shader_parameter("growth",clampf(h/nominal,.33,1.6) if stage<6 else 1.)
		plot.material.set_shader_parameter("storm",float(scenery.wet))
		plot.material.set_shader_parameter("lodging",life.paddy_lodged[i])

func field_coordinates(world:Vector2)->Vector2:
	var local:=world
	for step in 5:local+=world-field_point(local)
	return local

func nearest(point:Vector3)->int:
	var local:=field_coordinates(Vector2(point.x,point.z))
	var closest:=-1
	var distance:=2.75
	for i in plots.size():
		var outside:=((local-Vector2(plots[i].center)).abs()-Vector2(plots[i].extent)*.5).max(Vector2.ZERO)
		var d:=outside.length()
		if d<distance:
			distance=d
			closest=i
	return closest

func rain_runoff(dt:float,intensity:float)->void:
	var life=scenery.life
	life.dispatch_water(dt,intensity)
	var sim_seconds:float=dt*86400./life.day_seconds
	receive_wheel_water(life.release_flow*sim_seconds*1000.)
	if life.pump_flow>0.:
		for i in mini(4,plots.size()):
			var area:float=plots[i].extent.x*plots[i].extent.y
			life.paddy_depth[i]=minf(.19,life.paddy_depth[i]+life.pump_flow*sim_seconds/(4.*area)) if life.paddy_depth[i]<.19 else life.paddy_depth[i]
	var rain_depth:float=dt*1440./life.day_seconds*intensity*.00082
	for i in plots.size():
		life.paddy_depth[i]=minf(.29,float(life.paddy_depth[i])+rain_depth)
	preload("res://scripts/water_depth.gd").rise=life.channel_rise
	preload("res://scripts/water_depth.gd").drawdown=1.2*(1.-life.storage/24000.)
	channel_material.set_shader_parameter("reservoir_drop",preload("res://scripts/water_depth.gd").drawdown)
	channel_material.set_shader_parameter("water",.04+life.channel_rise)
	spill_sheet.visible=life.spill_litres>0.
	if life.spill_litres>0.:
		var source_height:float=.042+life.channel_rise
		var receiver_height:float=.021+life.paddy_depth[FEEDER]
		spill_sheet.position.y=.006+(source_height+receiver_height)*.5
		spill_sheet.rotation.z=atan2(source_height-receiver_height,1.25)
		receive_wheel_water(life.spill_litres)
		if water_clock-last_spill_wave>.85:
			var inlet:=field_point(Vector2(-30.,19.))
			disturb_water(Vector3(inlet.x-.38,.1,inlet.y),.6)
			last_spill_wave=water_clock

var last_spill_wave:=-10.

func receive_wheel_water(litres:float)->void:
	if litres<=0. or plots.size()<=FEEDER:return
	var life=scenery.life
	var depth:float=litres*.001/(LONG_SIZE.x*LONG_SIZE.y)
	for i in range(FEEDER,plots.size()):
		var available:=maxf(0.,.19-float(life.paddy_depth[i]))
		var retained:=minf(depth,available)
		life.paddy_depth[i]+=retained
		plots[i].surface.visible=life.paddy_depth[i]>.0003
		plots[i].water.set_shader_parameter("water",life.paddy_depth[i])
		depth-=retained
		if depth<=0.:break

func set_instances(batch:MultiMeshInstance3D,transforms:Array[Transform3D])->void:
	var mm:=batch.multimesh
	mm.instance_count=transforms.size()
	for index in transforms.size():
		mm.set_instance_transform(index,transforms[index])

func show_cuts(plot:Dictionary,cuts:Dictionary)->void:
	var standing:Array[Transform3D]=[]
	var stubble:Array[Transform3D]=[]
	for index in plot.roots.size():
		if cuts.has(index):stubble.append(plot.roots[index])
		else:standing.append(plot.roots[index])
	set_instances(plot.hills,standing)
	set_instances(plot.stubble,stubble)

func target_handful(pos:Vector3)->Dictionary:
	var center:=Vector2i(floori(pos.x),floori(pos.z))
	var closest:=CUT_REACH*CUT_REACH
	var target:Dictionary={}
	var life=scenery.life
	for dx in range(-1,2):
		for dz in range(-1,2):
			for id:Vector2i in nearby_hills.get(center+Vector2i(dx,dz),[]):
				var plot:=plots[id.x]
				if plot.stage!=5 or life.paddy_harvested[id.x].has(id.y):continue
				var base:Vector3=plot.roots[id.y].origin
				var distance:=Vector2(base.x-pos.x,base.z-pos.z).length_squared()
				if distance>closest or absf(pos.y-base.y)>1.25:continue
				closest=distance
				target={"plot":id.x,"hill":id.y,"cycle":life.paddy_harvest_cycles[id.x],"position":base}
	return target

func cut_handful(target:Dictionary)->bool:
	var i:=int(target.get("plot",-1))
	var hill:=int(target.get("hill",-1))
	if i<0 or i>=plots.size() or hill<0 or hill>=plots[i].roots.size():return false
	var life=scenery.life
	var crop:=Calendar.sample(life.days,i,life.paddy_cut[i])
	if crop.stage!=5 or target.get("cycle")!=crop.cycle:return false
	if life.paddy_harvested[i].has(hill):return false
	life.paddy_harvested[i][hill]=true
	life.paddy_handfuls+=1
	if life.paddy_harvested[i].size()==plots[i].roots.size():life.paddy_cut[i]=crop.cycle
	refresh()
	if scenery.persistent_life:life.store()
	return true

func handful_count()->int:
	return scenery.life.paddy_handfuls

func show_sheaves()->void:
	var stacks:Array[Transform3D]=[]
	var life=scenery.life
	for i in life.paddy_sheaves.size():
		var pos:Vector3=life.paddy_sheaves[i]
		var size:int=life.paddy_sheaf_sizes[i] if i<life.paddy_sheaf_sizes.size() else SHEAF_SIZE
		var radius:=sqrt(clampf(float(size)/SHEAF_SIZE,.2,1.))
		var yaw:=fposmod(pos.x*2.4+pos.z,TAU)
		var resting:=Basis(Vector3.UP,yaw)*Basis(Vector3.FORWARD,1.34)
		stacks.append(Transform3D(resting.scaled_local(Vector3(radius,1.,radius)),pos+Vector3.UP*.15))
	set_instances(sheaf_batch,stacks)

func tie_sheaf(pos:Vector3)->bool:
	if handful_count()==0 or not pos.is_finite():return false
	var life=scenery.life
	var bound:=mini(handful_count(),SHEAF_SIZE)
	life.paddy_handfuls-=bound
	life.paddy_sheaf_sizes.append(bound)
	life.paddy_sheaves.append(pos)
	show_sheaves()
	if scenery.persistent_life:life.store()
	return true

func walking_factor(at:Vector3)->float:
	var world:=Vector2(at.x,at.z)
	if not Rect2(-70.,3.,91.,117.).has_point(world):return 1.
	var local:=world
	for step in 5:local+=world-field_point(local)
	for i in plots.size():
		var delta:Vector2=(local-Vector2(plots[i].center)).abs()
		var inside:=Vector2(plots[i].extent)*.5-Vector2(.32,.32)
		if delta.x<inside.x and delta.y<inside.y:
			return .5 if scenery.life.paddy_depth[i]>.01 or scenery.life.paddy_saturation[i]>.6 else 1.
	return 1.

func advance_stage(i:int)->String:
	if i<0:return ""
	var life=scenery.life
	var current:=Calendar.sample(life.days,i,life.paddy_cut[i])
	for offset in range(1,91):
		var next:=Calendar.sample(life.days+offset,i,life.paddy_cut[i])
		if next.stage==current.stage:continue
		life.days+=offset
		life.revision+=1
		refresh()
		scenery.update_landscape()
		if scenery.persistent_life:life.store()
		return String(next.crop)+" · "+String(Calendar.NAMES[next.stage])
	return ""


# Lighter field-scale hills keep the full lowland visible with individually harvestable hills.
func long_rice_mesh(stage:int,distant:=false)->Mesh:
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var height:float=[.13,.22,.57,.80,.88,.88,.14][stage]
	var green:Color=[Color("#8da94d"),Color("#86a947"),Color("#60903b"),Color("#789848"),Color("#a79d49"),Color("#bdab56"),Color("#b29b65")][stage]
	for k in (3 if distant else 4 if stage<2 else 7):
		var out:=Vector3(cos(k*2.40),0,sin(k*2.40))
		var side:=out.cross(Vector3.UP)
		var h:=height*(.76+.23*absf(sin(k*4.3)))
		var base:=out*.032
		var tip:=base+Vector3.UP*h+out*h*.31
		if distant:
			st.set_color(green)
			for v in [base-side*.022,base+side*.022,tip]:st.add_vertex(v)
			continue
		Hill.strip(st,[base,base+Vector3.UP*h*.60+out*h*.10,tip],side,[.009,.024,.002],green.darkened(k*.018))
		if stage>=3 and stage<=5:
			var crown:=tip+out*.037+Vector3.UP*.045
			Hill.strip(st,[tip,crown,crown+out*.082-Vector3.UP*(.02+.03*(stage-3))],side,[.004,.021,.004],green.lightened(.18))
	st.generate_normals()
	return st.commit()

func waterline(point:Vector3)->float:
	var water=preload("res://scripts/water_depth.gd")
	var depth:float=water.at(point.x,point.z)
	var crest:float=water.bund(point.x,point.z)
	var offset:float=scenery.life.channel_rise-water.drawdown*smoothstep(229.,235.,point.z)
	if depth>.004 and depth+.04+offset>crest:return preload("res://scripts/test_world.gd").valley_grade(point.z)+.042+offset
	if point.x< -70 or point.x>19 or point.z<11 or point.z>119:return -INF
	var pos:=field_coordinates(Vector2(point.x,point.z))
	for i in plots.size():
		var edge:Vector2=abs(pos-Vector2(plots[i].center))-Vector2(plots[i].extent)*.5
		var level:float=.021+scenery.life.paddy_depth[i]
		if edge.x<0 and edge.y<0 and level>.025 and level>crest+.005:return level
	return -INF
