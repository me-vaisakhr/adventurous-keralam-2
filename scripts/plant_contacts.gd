extends Node3D
## Contact and harvest state for the individual plants inside the playable village.
var game
var cells:Dictionary={}
var catalogs:Dictionary={}
var debris:Array[Dictionary]=[]
var motion:Dictionary={}
var entered:Dictionary={}
var last_impact:=0
var last_walker:=Vector3.INF
var last_front:=Vector3.INF
var last_rear:=Vector3.INF
var last_day:=-1
var pick:Dictionary={}
var pick_time:=0.
const FLOWERS=["Chembarathi","Thechi"]
const GARDEN=["Chembarathi","Thechi","Croton","Fern"]

static func add_nuts(mesh:ArrayMesh)->void:
	var source:=mesh.surface_get_arrays(0)
	var tags:PackedVector2Array=source[Mesh.ARRAY_TEX_UV2]
	var crown:=Vector3.ZERO
	for i in tags.size():
		if tags[i].y>2.9:
			var uv:Vector2=source[Mesh.ARRAY_TEX_UV][i]
			crown=Vector3(uv.x,tags[i].x,uv.y)
			break
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var nut:=SphereMesh.new()
	nut.radius=.125;nut.height=.31;nut.radial_segments=8;nut.rings=4
	var a:=nut.get_mesh_arrays()
	for i in 8:
		var angle:=i*2.4
		var root:=crown+Vector3(cos(angle)*.22,-.24-.10*(i%3),sin(angle)*.22)
		for index in a[Mesh.ARRAY_INDEX]:
			st.set_color(Color(.24,.18,.076))
			st.set_uv(Vector2(root.x,root.z));st.set_uv2(Vector2(root.y,1.))
			st.set_normal(a[Mesh.ARRAY_NORMAL][index])
			st.add_vertex(root+Vector3(a[Mesh.ARRAY_VERTEX][index]))
	st.set_material(mesh.surface_get_material(0))
	st.commit(mesh)

func setup(owner_game)->void:
	game=owner_game
	for node in game.scenery.vegetation_nodes:
		var cell:=cell_at(node.global_position)
		if not cells.has(cell):cells[cell]=[]
		cells[cell].append(node)
		var p:Vector3=node.global_position
		var key:="%s@%d,%d"%[node.get_meta("species"),roundi(p.x*100),roundi(p.z*100)]
		node.set_meta("plant_key",key)
		var saved:Dictionary=game.scenery.life.plant_changes.get(key,{})
		if saved.has("fall"):fell(node,saved.fall,true)
		if saved.has("removed"):refresh_mask(node,saved)

func cell_at(at:Vector3)->Vector2i:return Vector2i(floori(at.x/5.),floori(at.z/5.))

func nearby(at:Vector3)->Array:
	var found:Array=[]
	var cell:=cell_at(at)
	for dx in range(-1,2):
		for dz in range(-1,2):found.append_array(cells.get(cell+Vector2i(dx,dz),[]))
	return found

func changes(node)->Dictionary:
	var key:String=node.get_meta("plant_key")
	var saved:Dictionary=game.scenery.life.plant_changes
	if not saved.has(key):saved[key]={}
	return saved[key]

func catalog(node:MeshInstance3D)->Dictionary:
	var mesh:=node.mesh
	if catalogs.has(mesh):return catalogs[mesh]
	var result:Dictionary={}
	var garden:bool=node.get_meta("species") in GARDEN
	for surface in mesh.get_surface_count():
		var a:=mesh.surface_get_arrays(surface)
		var custom=a[Mesh.ARRAY_CUSTOM0]
		var indices:PackedInt32Array=a[Mesh.ARRAY_INDEX] if a[Mesh.ARRAY_INDEX]!=null else PackedInt32Array()
		var positions:PackedVector3Array=a[Mesh.ARRAY_VERTEX]
		for offset in range(0,indices.size() if not indices.is_empty() else positions.size(),3):
			var i:int=indices[offset] if not indices.is_empty() else offset
			var tag:Vector4
			if garden:
				if custom[i*4+3]!=2.:continue
				tag=Vector4(custom[i*4],custom[i*4+1],custom[i*4+2],2.)
			else:
				var uv2:Vector2=a[Mesh.ARRAY_TEX_UV2][i]
				if uv2.y<.5:continue
				var uv:Vector2=a[Mesh.ARRAY_TEX_UV][i]
				tag=Vector4(uv.x,uv2.x,uv.y,uv2.y)
			if not result.has(tag):result[tag]={"surface":surface,"faces":[]}
			result[tag].faces.append(offset)
	catalogs[mesh]=result
	return result

func anchor(t:Vector4)->Vector3:return Vector3(t.x,t.y,t.z)

func ready_organ(node:MeshInstance3D,t:Vector4)->bool:
	var age=node.get_instance_shader_parameter("maturity")
	var maturity:float=.5 if age==null else float(age)
	var p:=node.global_position
	var seed_value:=floorf(p.x*10.+.5)*.0371+floorf(p.z*10.+.5)*.0137
	var day:float=game.scenery.life.days
	var species:String=node.get_meta("species")
	if species in FLOWERS:
		var root:=(anchor(t)*100.+Vector3.ONE*.5).floor()
		var variation:=fposmod(root.dot(Vector3(.071,.031,.053))+seed_value,1.)
		var cohort:=fposmod(day/(4.7 if species=="Chembarathi" else 34.)+variation,1.)
		var daylight:=fposmod(day+.48,1.)
		return maturity>.07 and cohort>.27 and cohort<.91 and (species!="Chembarathi" or (daylight>.24 and daylight<.79))
	var phase:=fposmod(day/(350. if species=="plantain-fruiting" else 365.)+fposmod(seed_value,1.)*(1. if species=="plantain-fruiting" else .13),1.)
	if t.w>=3.:return fposmod((t.w-3.)*.89+day/720.+fposmod(seed_value,1.)*.32,1.)>.77
	if species=="plantain-fruiting":return phase>.80 and phase<.95
	if species.begins_with("coconut"):phase=fposmod(day/310.+fposmod(seed_value,1.)+floorf(t.x*3.)*.17,1.)
	return maturity>.19 and maturity<.95 and phase>.62 and phase<.92

func refresh_mask(node:MeshInstance3D,state:Dictionary)->void:
	var removed:Dictionary=state.get("removed",{})
	for t in removed.keys():
		if removed[t]<=game.scenery.life.days:removed.erase(t)
	var params:=PackedVector4Array()
	for tag in removed:params.append(tag)
	var count:=params.size()
	params.resize(64)
	for i in node.mesh.get_surface_count():
		var mat=node.get_surface_override_material(i)
		if mat==null:
			if count==0:continue
			mat=node.mesh.surface_get_material(i).duplicate()
			node.set_surface_override_material(i,mat)
			game.scenery.plant_materials.append(mat)
		mat.set_shader_parameter("removed",params)
		mat.set_shader_parameter("removed_count",count)

func remove_organ(node:MeshInstance3D,tag:Vector4)->bool:
	var state:=changes(node)
	if not state.has("removed"):state.removed={}
	if state.removed.has(tag) or state.removed.size()>=64:return false
	var species:String=node.get_meta("species")
	var days:=365.
	if species in FLOWERS:days=4.7 if species=="Chembarathi" else 34.
	elif species.begins_with("coconut"):days=310. if tag.w<3. else 720.
	elif species=="plantain-fruiting":days=350.
	state.removed[tag]=game.scenery.life.days+days
	refresh_mask(node,state)
	return true

func flower(at:Vector3)->Dictionary:
	if not pick.is_empty():return {}
	var best:=INF
	var result:Dictionary={}
	for node in nearby(at):
		if node.get_meta("species") not in FLOWERS or node.global_position.distance_squared_to(at)>3.:continue
		var removed:Dictionary=game.scenery.life.plant_changes.get(node.get_meta("plant_key"),{}).get("removed",{})
		for tag in catalog(node):
			if removed.has(tag) or not ready_organ(node,tag):continue
			var point:Vector3=node.to_global(anchor(tag))
			var reach:=point.distance_to(at+Vector3.UP*.95)
			if reach<.98 and reach<best:
				best=reach;result={"node":node,"tag":tag,"point":point}
	return result

func flower_action(at:Vector3)->Dictionary:
	var target:=flower(at)
	if not target.is_empty():
		return {"id":"pluck-flower","label":"Pluck "+str(target.node.get_meta("species")),"enabled":true,"reason":""}
	var closest:MeshInstance3D
	var best:=2.25*2.25
	for node in nearby(at):
		if node.get_meta("species") not in FLOWERS:continue
		var distance:float=node.global_position.distance_squared_to(at)
		if distance<best:
			best=distance;closest=node
	if closest==null:return {}
	var hint:="Step closer to an open bloom"
	if best<.85*.85:hint="No open bloom within reach · try the next shrub"
	return {"id":"inspect-flowers","label":"Inspect "+str(closest.get_meta("species")),"enabled":true,"reason":"","hint":hint}

func start_pick()->void:
	if not game.policy.is_on_foot() or game.walker.locked:return
	pick=flower(game.walker.position)
	if pick.is_empty():return
	game.walker.lock(true)
	pick_time=0.

func pick_tick(dt:float)->void:
	if pick.is_empty():return
	pick_time+=dt
	game.walker.turn_toward(pick.point,dt)
	var weight:=smoothstep(0.,.35,pick_time)*(1.-smoothstep(.53,.88,pick_time))
	game.person.pose_reach(game.jeep,pick.point,weight)
	if pick_time>=.42 and not pick.has("taken"):
		pick.taken=true
		var node=pick.node
		if remove_organ(node,pick.tag):
			var kind:String=node.get_meta("species")
			var held:Dictionary=game.scenery.life.flowers_collected
			held[kind]=int(held.get(kind,0))+1
			game.tell("Picked %s · %d collected"%[kind,held[kind]],3)
			shake(node,game.walker.position-node.global_position,.10)
	if pick_time>=.9:
		pick.clear();game.walker.lock(false)

func shake(node:MeshInstance3D,direction:Vector3,amount:float)->void:
	if node.has_meta("fallen"):return
	var flat:=Vector3(direction.x,0,direction.z).normalized()
	if flat.is_zero_approx():flat=Vector3.RIGHT
	var base:Basis=motion[node].base if motion.has(node) else node.basis
	motion[node]={"base":base,"axis":Vector3.UP.cross(flat),"age":0.,"amount":amount}

func drop(node:MeshInstance3D,tag:Vector4,direction:Vector3)->void:
	var part:Dictionary=catalog(node)[tag]
	var a:=node.mesh.surface_get_arrays(part.surface)
	var indices=a[Mesh.ARRAY_INDEX]
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for offset in part.faces:
		for j in 3:
			var i:int=indices[offset+j] if indices!=null and indices.size()>0 else offset+j
			st.set_normal(a[Mesh.ARRAY_NORMAL][i])
			st.add_vertex(Vector3(a[Mesh.ARRAY_VERTEX][i])-anchor(tag))
	var mat:=StandardMaterial3D.new()
	mat.cull_mode=BaseMaterial3D.CULL_DISABLED
	mat.albedo_color=Color("#827143") if tag.w>=3. else Color("#86633c") if str(node.get_meta("species")).begins_with("coconut") else Color("#a99645")
	st.set_material(mat)
	var item:=MeshInstance3D.new()
	item.mesh=st.commit()
	add_child(item)
	item.global_transform=Transform3D(node.global_basis,node.to_global(anchor(tag)))
	if debris.size()>=32:debris.pop_front().item.queue_free()
	debris.append({"item":item,"nut":str(node.get_meta("species")).begins_with("coconut") and tag.w<3.,"v":direction*.65,"age":0.,"leaf":tag.w>=3.,"rest":false,"radius":maxf(.025,item.get_aabb().size.y*item.scale.y*.35)})

func strike(node:MeshInstance3D,direction:Vector3,speed:float)->void:
	if node.has_meta("fallen"):return
	var species:String=node.get_meta("species")
	shake(node,direction,clampf(speed*.012,.024,.20))
	if speed<2.5:return
	var count:=0
	var organs:=catalog(node).keys()
	organs.sort_custom(func(a:Vector4,b:Vector4):return a.w<b.w)
	for tag in organs:
		if ready_organ(node,tag) and remove_organ(node,tag):
			drop(node,tag,direction)
			count+=1
			if count>=clampi(floori(speed/3.),1,4):break
	var resistance:=5. if species=="plantain-fruiting" else clampf(node.get_aabb().size.y*node.scale.y*1.7,6.,21.)
	if speed>resistance:fell(node,direction,false)

func fell(node:MeshInstance3D,direction:Vector3,instant:bool)->void:
	var idx:int=node.get_meta("proxy",-1)
	if idx<0:return
	var flat:=Vector3(direction.x,0,direction.z).normalized()
	if flat.is_zero_approx():flat=Vector3.RIGHT
	var original:Basis=motion[node].base if motion.has(node) else node.basis
	motion.erase(node)
	node.set_meta("fallen",true)
	node.visibility_range_end=0.
	if node.has_node("DistantCanopy"):node.get_node("DistantCanopy").hide()
	changes(node).fall=flat
	var proxy:Dictionary=game.scenery.collision_obstacles[idx]
	var tip:=Vector3.UP*node.get_aabb().size.y*.70
	if String(node.get_meta("species")).begins_with("coconut"):
		for tag in catalog(node):
			if tag.w>=3.:
				tip=anchor(tag)
				break
	var axis:=Vector3.UP.cross(flat)
	var radius:=float(proxy.radius)
	var low:=0.
	var high:=PI*.79
	for i in 14:
		var angle:=(low+high)*.5
		var point:=node.global_position+original.rotated(axis,angle)*tip
		if point.y>game.scenery.height_at(point.x,point.z)+radius:low=angle
		else:high=angle
	if instant:
		node.basis=original.rotated(axis,high)
		land(node,tip,idx,false)
	else:
		var tween:=create_tween().set_process_mode(Tween.TWEEN_PROCESS_PHYSICS)
		tween.tween_method(func(angle:float):node.basis=original.rotated(axis,angle),0.,high,clampf(sqrt((original*tip).length()/4.),.68,1.85)).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
		tween.tween_callback(land.bind(node,tip,idx,true))

func land(node:MeshInstance3D,tip:Vector3,idx:int,impact:bool)->void:
	var origin:=node.global_position
	var crown:=node.to_global(tip)
	var flat:=Vector3(crown.x-origin.x,0.,crown.z-origin.z)
	var length:=flat.length()
	flat=flat.normalized()
	var proxy:Dictionary=game.scenery.collision_obstacles[idx]
	proxy.maxY=proxy.minY+.28
	var updated:Array[int]=[idx]
	game.scenery.trunks_changed.emit(updated)
	# Represent the downed stem in both the bridge and character physics.
	var steps:=maxi(1,ceili(length/maxf(.23,float(proxy.radius)*1.6)))
	for i in steps:
		var p:=node.global_position+flat*(length*(i+.5)/steps)
		var y:float=game.scenery.height_at(p.x,p.z)
		var radius:=maxf(.14,float(proxy.radius))
		game.scenery.register_proxy({"kind":"tree","x":p.x,"z":p.z,"radius":radius,"minY":y,"maxY":y+radius*2.},proxy.obstacleId+"/fallen",str(i))
		var body:=StaticBody3D.new()
		var shape:=CollisionShape3D.new()
		var cylinder:=CylinderShape3D.new()
		cylinder.radius=radius;cylinder.height=radius*2.
		shape.shape=cylinder;body.add_child(shape);add_child(body)
		body.global_position=Vector3(p.x,y+cylinder.height*.5,p.z)
	if impact:
		var sound:=AudioStreamPlayer3D.new()
		sound.stream=preload("res://adventure/assets/audio/mud02.ogg")
		sound.pitch_scale=.57
		sound.unit_size=5.
		add_child(sound)
		sound.global_position=crown
		sound.finished.connect(sound.queue_free)
		sound.play()
		var fx=game.jeep.get_node("CollisionEffects")
		for fraction in [.52,.94]:
			var at:=origin.lerp(crown,fraction)
			at.y=game.scenery.height_at(at.x,at.z)+.045
			var field=game.world_extension.field
			var level:float=field.waterline(at)
			var wet:=is_finite(level) and level>=at.y-.08
			if wet:field.disturb_water(at,1.)
			else:fx.cloud(at,flat,clampf(length/6.,.36,1.),false)
			for i in 7:fx.add_piece(at,flat,.48,1,Color("#715735"))
	game.scenery_sent=false

func tick(dt:float)->void:
	pick_tick(dt)
	var walker_pos:Vector3=game.walker.global_position if game.policy.is_on_foot() else Vector3(9999,9999,9999)
	var front:Vector3=game.jeep.to_global(Vector3(0,0,-1.15))
	var rear:Vector3=game.jeep.to_global(Vector3(0,0,1.15))
	if last_walker.distance_squared_to(walker_pos)>.0009 or last_front.distance_squared_to(front)>.0009 or last_rear.distance_squared_to(rear)>.0009:
		for material in game.scenery.contact_materials:
			material.set_shader_parameter("walker_contact",walker_pos)
			material.set_shader_parameter("front_contact",front)
			material.set_shader_parameter("rear_contact",rear)
		last_walker=walker_pos;last_front=front;last_rear=rear
	var current:Dictionary={}
	var actors:Array=[[game.jeep.global_position,true]]
	if game.policy.is_on_foot():actors.append([game.walker.global_position,false])
	for actor in actors:
		var p:Vector3=actor[0]
		for node in nearby(p):
			if node.has_meta("fallen"):continue
			var is_jeep:bool=actor[1]
			var delta:Vector3=node.global_position-p
			if absf(delta.y)>1.6:continue
			var close:bool
			if is_jeep:
				var local:Vector3=game.jeep.to_local(node.global_position)
				close=absf(local.x)<1.02 and absf(local.z)<1.98
			else:close=Vector2(delta.x,delta.z).length()<.65
			if not close:continue
			var actor_bit:=2 if is_jeep else 1
			current[node]=int(current.get(node,0))|actor_bit
			if int(entered.get(node,0))&actor_bit:continue
			var speed:float=absf(float(game.state.jeep.speed)) if is_jeep else game.walker.velocity.length()
			if speed<.12:
				current[node]=int(current[node])&~actor_bit
				continue
			if is_jeep and node.get_meta("species") not in GARDEN:strike(node,delta.normalized(),minf(speed,2.4))
			else:shake(node,delta,.095 if is_jeep else .045)
	entered=current
	for hit in game.state.get("impacts",[]):
		if int(hit.id)<=last_impact:continue
		last_impact=hit.id
		if hit.kind!="tree":continue
		var contact:=Vector3(hit.x,0,hit.z)
		var closest:MeshInstance3D
		var distance:=1.1
		for node in nearby(contact):
			if int(node.get_meta("proxy",-1))<0:continue
			var d:=Vector2(node.global_position.x-hit.x,node.global_position.z-hit.z).length()
			if d<distance:closest=node;distance=d
		if closest:strike(closest,Vector3(-hit.nx,0,-hit.nz).normalized(),hit.speed)
	for node in motion.keys():
		var m:Dictionary=motion[node]
		m.age+=dt
		node.basis=Basis(m.base).rotated(m.axis,sin(m.age*10.)*exp(-m.age*2.7)*m.amount)
		if m.age>2.1:node.basis=m.base;motion.erase(node)
	for d in debris:
		if d.rest:continue
		d.age+=dt
		var item:MeshInstance3D=d.item
		d.v.y=maxf(float(d.v.y)-9.8*dt,-1.7 if d.leaf else -16.)
		var before:=item.position
		item.position+=Vector3(d.v)*dt
		for home in game.scenery.homes.values():
			var strike:Dictionary=home.roof_hit(before,item.position,d.radius)
			if strike.is_empty():continue
			if d.nut and home.kind!="hut" and d.v.y< -3.5:home.mark(Vector3(item.position.x,strike.y-d.radius,item.position.z),true)
			item.position.y=strike.y
			d.v.z=strike.side*maxf(1.2,absf(d.v.z))
			d.v.y=-absf(d.v.z)*strike.slope
			break
		item.rotate_x(dt*(1.7 if d.leaf else 3.))
		var ground:float=game.scenery.height_at(item.position.x,item.position.z)+d.radius
		if item.position.y<=ground:
			item.position.y=ground;d.rest=true
	var day:=floori(game.scenery.life.days)
	if day!=last_day:
		last_day=day
		for node in game.scenery.vegetation_nodes:
			var saved:Dictionary=game.scenery.life.plant_changes.get(node.get_meta("plant_key"),{})
			if not saved.get("removed",{}).is_empty():refresh_mask(node,saved)
